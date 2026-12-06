// Captures the audio of chosen apps, or of everything but chosen apps, with Core Audio process taps.
// Screen shares exclude Petal (no echo of the call); window shares include only that window's app.

#import <AppKit/AppKit.h>
#import <AudioToolbox/AudioToolbox.h>
#import <CoreAudio/AudioHardwareTapping.h>
#import <CoreAudio/CATapDescription.h>
#import <CoreAudio/CoreAudio.h>
#import <CoreGraphics/CoreGraphics.h>
#include <napi.h>

#include <algorithm>
#include <atomic>
#include <string>
#include <vector>

namespace {

AudioObjectPropertyAddress Address(AudioObjectPropertySelector selector) {
    return {selector, kAudioObjectPropertyScopeGlobal, kAudioObjectPropertyElementMain};
}

struct AudioProcess {
    AudioObjectID object;
    pid_t pid;
    std::string bundle;
};

std::string ToString(CFStringRef value) {
    if (!value) return "";
    return [(__bridge NSString *)value UTF8String] ?: "";
}

// Every process Core Audio knows; a process only appears once it has used audio.
std::vector<AudioProcess> AudioProcesses() {
    std::vector<AudioProcess> out;
    AudioObjectPropertyAddress list = Address(kAudioHardwarePropertyProcessObjectList);
    UInt32 size = 0;
    if (AudioObjectGetPropertyDataSize(kAudioObjectSystemObject, &list, 0, nullptr, &size) != noErr) return out;
    std::vector<AudioObjectID> objects(size / sizeof(AudioObjectID));
    if (AudioObjectGetPropertyData(kAudioObjectSystemObject, &list, 0, nullptr, &size, objects.data()) != noErr)
        return out;
    for (AudioObjectID object : objects) {
        AudioProcess process{object, -1, ""};
        UInt32 pidSize = sizeof(pid_t);
        AudioObjectPropertyAddress pid = Address(kAudioProcessPropertyPID);
        AudioObjectGetPropertyData(object, &pid, 0, nullptr, &pidSize, &process.pid);
        CFStringRef bundle = nullptr;
        UInt32 bundleSize = sizeof(bundle);
        AudioObjectPropertyAddress bundleAddress = Address(kAudioProcessPropertyBundleID);
        if (AudioObjectGetPropertyData(object, &bundleAddress, 0, nullptr, &bundleSize, &bundle) == noErr && bundle) {
            process.bundle = ToString(bundle);
            CFRelease(bundle);
        }
        out.push_back(process);
    }
    return out;
}

std::string BundleOf(pid_t pid) {
    NSRunningApplication *app = [NSRunningApplication runningApplicationWithProcessIdentifier:pid];
    return app.bundleIdentifier ? app.bundleIdentifier.UTF8String : "";
}

NSString *DefaultOutputUID() {
    AudioObjectPropertyAddress address = Address(kAudioHardwarePropertyDefaultOutputDevice);
    AudioDeviceID device = kAudioObjectUnknown;
    UInt32 size = sizeof(device);
    if (AudioObjectGetPropertyData(kAudioObjectSystemObject, &address, 0, nullptr, &size, &device) != noErr)
        return nil;
    CFStringRef uid = nullptr;
    size = sizeof(uid);
    address = Address(kAudioDevicePropertyDeviceUID);
    if (AudioObjectGetPropertyData(device, &address, 0, nullptr, &size, &uid) != noErr) return nil;
    return (__bridge_transfer NSString *)uid;
}

struct Chunk {
    std::vector<float> samples;
    double rate;
    uint32_t channels;
};

class Capture : public Napi::ObjectWrap<Capture> {
  public:
    static Napi::Function Define(Napi::Env env) {
        return DefineClass(env, "Capture", {InstanceMethod("stop", &Capture::Stop)});
    }

    Capture(const Napi::CallbackInfo &info) : Napi::ObjectWrap<Capture>(info) {
        Napi::Object options = info[0].As<Napi::Object>();
        include_ = options.Get("mode").As<Napi::String>().Utf8Value() == "include";
        pid_ = options.Get("pid").As<Napi::Number>().Int32Value();
        // Apps play from helper processes, so match the app's bundle id prefix as well as its pid.
        prefix_ = BundleOf(pid_);
        tsfn_ = Napi::ThreadSafeFunction::New(info.Env(), info[1].As<Napi::Function>(), "screen-audio", 0, 1);
        queue_ = dispatch_queue_create("app.petal.screen-audio", DISPATCH_QUEUE_SERIAL);
        if (@available(macOS 14.2, *)) {
            listener_ = ^(UInt32, const AudioObjectPropertyAddress *) {
              Rebuild();
            };
            AudioObjectPropertyAddress list = Address(kAudioHardwarePropertyProcessObjectList);
            AudioObjectAddPropertyListenerBlock(kAudioObjectSystemObject, &list, queue_, listener_);
            dispatch_async(queue_, ^{
              Rebuild();
            });
        }
    }

    ~Capture() override { Shutdown(); }

  private:
    Napi::Value Stop(const Napi::CallbackInfo &info) {
        Shutdown();
        return info.Env().Undefined();
    }

    void Shutdown() {
        if (stopped_.exchange(true)) return;
        if (listener_) {
            AudioObjectPropertyAddress list = Address(kAudioHardwarePropertyProcessObjectList);
            AudioObjectRemovePropertyListenerBlock(kAudioObjectSystemObject, &list, queue_, listener_);
        }
        dispatch_sync(queue_, ^{
          Teardown();
        });
        tsfn_.Release();
    }

    bool Matches(const AudioProcess &process) const {
        if (process.pid == pid_) return true;
        return !prefix_.empty() && process.bundle.rfind(prefix_, 0) == 0;
    }

    // Runs on queue_ whenever the system's process list changes.
    void Rebuild() API_AVAILABLE(macos(14.2)) {
        if (stopped_) return;
        std::vector<AudioObjectID> selected;
        for (const AudioProcess &process : AudioProcesses())
            if (Matches(process)) selected.push_back(process.object);
        std::sort(selected.begin(), selected.end());
        if ((tap_ || failed_) && selected == selected_) return;
        selected_ = selected;

        NSMutableArray<NSNumber *> *objects = [NSMutableArray array];
        for (AudioObjectID object : selected) [objects addObject:@(object)];
        // Retargets the live tap: every new tap asks for permission again until it is granted.
        if (tap_) {
            description_.processes = objects;
            __unsafe_unretained CATapDescription *description = description_;
            AudioObjectPropertyAddress address = Address(kAudioTapPropertyDescription);
            AudioObjectSetPropertyData(tap_, &address, 0, nullptr, sizeof(description), &description);
            return;
        }
        // A window's app that hasn't played anything yet has nothing to tap; wait for it to appear.
        if (failed_ || (include_ && selected.empty())) return;

        description_ = include_ ? [[CATapDescription alloc] initStereoMixdownOfProcesses:objects]
                                : [[CATapDescription alloc] initStereoGlobalTapButExcludeProcesses:objects];
        description_.name = @"Petal screen audio";
        description_.privateTap = YES;
        description_.muteBehavior = CATapUnmuted;
        if (AudioHardwareCreateProcessTap(description_, &tap_) != noErr) {
            tap_ = kAudioObjectUnknown;
            failed_ = true;
            return;
        }

        AudioStreamBasicDescription format = {};
        UInt32 size = sizeof(format);
        AudioObjectPropertyAddress formatAddress = Address(kAudioTapPropertyFormat);
        AudioObjectGetPropertyData(tap_, &formatAddress, 0, nullptr, &size, &format);
        rate_ = format.mSampleRate;

        NSString *output = DefaultOutputUID();
        if (!output) return Fail();
        NSDictionary *aggregate = @{
            @kAudioAggregateDeviceNameKey : @"Petal screen audio",
            @kAudioAggregateDeviceUIDKey : [NSUUID UUID].UUIDString,
            @kAudioAggregateDeviceMainSubDeviceKey : output,
            @kAudioAggregateDeviceIsPrivateKey : @YES,
            @kAudioAggregateDeviceIsStackedKey : @NO,
            @kAudioAggregateDeviceTapAutoStartKey : @YES,
            @kAudioAggregateDeviceSubDeviceListKey : @[ @{@kAudioSubDeviceUIDKey : output} ],
            @kAudioAggregateDeviceTapListKey :
                @[ @{@kAudioSubTapDriftCompensationKey : @YES, @kAudioSubTapUIDKey : description_.UUID.UUIDString} ],
        };
        if (AudioHardwareCreateAggregateDevice((__bridge CFDictionaryRef)aggregate, &device_) != noErr) {
            device_ = kAudioObjectUnknown;
            return Fail();
        }

        double rate = rate_;
        Napi::ThreadSafeFunction tsfn = tsfn_;
        OSStatus status = AudioDeviceCreateIOProcIDWithBlock(
            &proc_, device_, nullptr,
            ^(const AudioTimeStamp *, const AudioBufferList *input, const AudioTimeStamp *, AudioBufferList *,
              const AudioTimeStamp *) {
              if (!input || input->mNumberBuffers == 0) return;
              auto *chunk = new Chunk{{}, rate, 0};
              if (input->mNumberBuffers == 1) {
                  const AudioBuffer &buffer = input->mBuffers[0];
                  chunk->channels = buffer.mNumberChannels;
                  const float *data = static_cast<const float *>(buffer.mData);
                  chunk->samples.assign(data, data + buffer.mDataByteSize / sizeof(float));
              } else {
                  // Non-interleaved: one buffer per channel, interleaved here for the worklet.
                  chunk->channels = input->mNumberBuffers;
                  UInt32 frames = input->mBuffers[0].mDataByteSize / sizeof(float);
                  chunk->samples.resize(frames * chunk->channels);
                  for (UInt32 c = 0; c < chunk->channels; c++) {
                      const float *data = static_cast<const float *>(input->mBuffers[c].mData);
                      for (UInt32 f = 0; f < frames; f++) chunk->samples[f * chunk->channels + c] = data[f];
                  }
              }
              if (tsfn.NonBlockingCall(chunk, Deliver) != napi_ok) delete chunk;
            });
        if (status != noErr || AudioDeviceStart(device_, proc_) != noErr) Fail();
    }

    void Fail() {
        Teardown();
        failed_ = true;
    }

    static void Deliver(Napi::Env env, Napi::Function callback, Chunk *chunk) {
        if (env && callback) {
            Napi::Float32Array samples = Napi::Float32Array::New(env, chunk->samples.size());
            std::copy(chunk->samples.begin(), chunk->samples.end(), samples.Data());
            callback.Call({samples, Napi::Number::New(env, chunk->rate), Napi::Number::New(env, chunk->channels)});
        }
        delete chunk;
    }

    void Teardown() {
        if (device_) {
            if (proc_) {
                AudioDeviceStop(device_, proc_);
                AudioDeviceDestroyIOProcID(device_, proc_);
                proc_ = nullptr;
            }
            AudioHardwareDestroyAggregateDevice(device_);
            device_ = kAudioObjectUnknown;
        }
        if (tap_) {
            if (@available(macOS 14.2, *)) AudioHardwareDestroyProcessTap(tap_);
            tap_ = kAudioObjectUnknown;
        }
    }

    bool include_ = false;
    pid_t pid_ = -1;
    std::string prefix_;
    Napi::ThreadSafeFunction tsfn_;
    dispatch_queue_t queue_ = nullptr;
    AudioObjectPropertyListenerBlock listener_ = nil;
    std::atomic<bool> stopped_{false};
    std::vector<AudioObjectID> selected_;
    bool failed_ = false;
    CATapDescription *description_ = nil;
    AudioObjectID tap_ = kAudioObjectUnknown;
    AudioDeviceID device_ = kAudioObjectUnknown;
    AudioDeviceIOProcID proc_ = nullptr;
    double rate_ = 48000;
};

Napi::Value IsSupported(const Napi::CallbackInfo &info) {
    if (@available(macOS 14.2, *)) return Napi::Boolean::New(info.Env(), true);
    return Napi::Boolean::New(info.Env(), false);
}

// The pid that owns a window, from desktopCapturer's window:<id>:0 source id.
Napi::Value WindowOwner(const Napi::CallbackInfo &info) {
    CGWindowID window = info[0].As<Napi::Number>().Uint32Value();
    CFArrayRef list = CGWindowListCopyWindowInfo(kCGWindowListOptionIncludingWindow, window);
    if (!list) return info.Env().Null();
    Napi::Value result = info.Env().Null();
    if (CFArrayGetCount(list) > 0) {
        NSDictionary *entry = (__bridge NSDictionary *)CFArrayGetValueAtIndex(list, 0);
        NSNumber *pid = entry[(__bridge NSString *)kCGWindowOwnerPID];
        if (pid) result = Napi::Number::New(info.Env(), pid.intValue);
    }
    CFRelease(list);
    return result;
}

Napi::Object Init(Napi::Env env, Napi::Object exports) {
    exports.Set("isSupported", Napi::Function::New(env, IsSupported));
    exports.Set("windowOwner", Napi::Function::New(env, WindowOwner));
    exports.Set("Capture", Capture::Define(env));
    return exports;
}

}  // namespace

NODE_API_MODULE(screen_audio, Init)
