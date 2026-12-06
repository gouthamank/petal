// Holds stereo audio between two clocks: frames arrive in capture-sized bursts at the capture's rate
// and leave in render quanta at the AudioContext's rate.

const CHANNELS = 2;

export class FrameQueue {
    private readonly buffer: Float32Array;
    private read = 0;
    private size = 0;
    private primed = false;
    // Fractional position into the next input chunk when resampling.
    private phase = 0;

    constructor(
        private readonly rate: number,
        // ~40 ms of slack before playback starts, and the band drift correction keeps it in.
        private readonly target = Math.round(rate * 0.04),
        private readonly capacity = rate,
    ) {
        this.buffer = new Float32Array(capacity * CHANNELS);
    }

    get buffered(): number {
        return this.size;
    }

    push(samples: Float32Array, channels: number, rate: number): void {
        const frames = Math.floor(samples.length / channels);
        const at = (frame: number, channel: number) =>
            samples[frame * channels + Math.min(channel, channels - 1)]!;
        if (rate === this.rate) {
            for (let f = 0; f < frames; f++) this.write(at(f, 0), at(f, 1));
            return;
        }
        // Linear resampling; the capture runs at 48 kHz in practice, so this is rarely used.
        const step = rate / this.rate;
        for (; this.phase < frames - 1; this.phase += step) {
            const i = Math.floor(this.phase);
            const t = this.phase - i;
            this.write(
                at(i, 0) * (1 - t) + at(i + 1, 0) * t,
                at(i, 1) * (1 - t) + at(i + 1, 1) * t,
            );
        }
        this.phase -= frames - 1;
    }

    // Fills one render quantum per channel; silence until there's enough slack, and after an underrun.
    pull(output: Float32Array[]): void {
        const frames = output[0]?.length ?? 0;
        if (!this.primed && this.size >= this.target) this.primed = true;
        if (!this.primed) return output.forEach((channel) => channel.fill(0));
        // Drift: the two clocks never match exactly, so nudge the backlog back toward the target.
        if (this.size > this.target * 2) this.skip(1);
        const repeat = this.size < this.target / 2;
        for (let f = 0; f < frames; f++) {
            if (this.size === 0) {
                this.primed = false;
                for (const channel of output) channel.fill(0, f);
                return;
            }
            const index = this.read * CHANNELS;
            for (let c = 0; c < output.length; c++)
                output[c]![f] = this.buffer[index + Math.min(c, CHANNELS - 1)]!;
            if (!(repeat && f === 0)) this.skip(1);
        }
    }

    private write(left: number, right: number): void {
        // Full: drop the oldest frame rather than the newest, so latency stays bounded.
        if (this.size === this.capacity) this.skip(1);
        const index = ((this.read + this.size) % this.capacity) * CHANNELS;
        this.buffer[index] = left;
        this.buffer[index + 1] = right;
        this.size++;
    }

    private skip(frames: number): void {
        const n = Math.min(frames, this.size);
        this.read = (this.read + n) % this.capacity;
        this.size -= n;
    }
}
