import { FrameQueue } from './frameQueue';

// Plays audio frames from a native capture, handed over as a MessagePort, into a MediaStreamTrack.
class ScreenAudioProcessor extends AudioWorkletProcessor {
    constructor() {
        super();
        this.queue = new FrameQueue(sampleRate);
        this.port.onmessage = (event) => {
            const source = event.data.port;
            source.onmessage = (message) => {
                const { samples, channels, rate } = message.data;
                this.queue.push(samples, channels, rate);
            };
        };
    }

    process(_inputs, outputs) {
        this.queue.pull(outputs[0]);
        return true;
    }
}

registerProcessor('screen-audio', ScreenAudioProcessor);
