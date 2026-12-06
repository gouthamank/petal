import type { Platform } from '#app/platform/types';

export interface ScreenAudio {
    track: MediaStreamTrack;
    close(): void;
}

// Turns a port of native audio frames into a track that can be produced like any other.
async function trackFrom(port: MessagePort): Promise<ScreenAudio> {
    const context = new AudioContext({ sampleRate: 48_000 });
    await context.audioWorklet.addModule(`${import.meta.env.BASE_URL}screen-audio-worklet.js`);
    const node = new AudioWorkletNode(context, 'screen-audio', {
        numberOfInputs: 0,
        numberOfOutputs: 1,
        outputChannelCount: [2],
    });
    node.port.postMessage({ port }, [port]);
    const destination = context.createMediaStreamDestination();
    node.connect(destination);
    return {
        track: destination.stream.getAudioTracks()[0]!,
        close: () => {
            node.disconnect();
            port.close();
            void context.close();
        },
    };
}

const READY_MS = 2000;

// The capture's first message says whether it started; a crashed capture never says.
export function captureStarted(port: MessagePort, timeoutMs = READY_MS): Promise<boolean> {
    return new Promise((resolve) => {
        const done = (started: boolean) => {
            clearTimeout(timer);
            port.onmessage = null;
            resolve(started);
        };
        const timer = setTimeout(() => done(false), timeoutMs);
        port.onmessage = (event: MessageEvent<{ ready?: boolean }>) =>
            done(event.data.ready === true);
    });
}

// The desktop app answers every screen pick; null when the pick has no native audio.
export function screenAudioSource(
    platform: Platform,
): (() => Promise<ScreenAudio | null>) | undefined {
    const native = platform.screenAudio;
    if (!native) return undefined;
    return async () => {
        const port = await native.take();
        if (!port) return null;
        if (await captureStarted(port)) return trackFrom(port);
        port.close();
        return null;
    };
}

export const stopNativeScreenAudio = (platform: Platform) => platform.screenAudio?.stop();
