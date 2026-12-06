import { FrameQueue } from './frameQueue';

const RATE = 1000;
const quantum = (frames = 10) => [new Float32Array(frames), new Float32Array(frames)];
const ramp = (frames: number, from = 1) =>
    Float32Array.from({ length: frames * 2 }, (_, i) => from + Math.floor(i / 2));

it('stays silent until it holds the target, then plays frames in order', () => {
    const queue = new FrameQueue(RATE, 40);
    queue.push(ramp(30), 2, RATE);
    const out = quantum();
    queue.pull(out);
    expect([...out[0]!]).toEqual(Array(10).fill(0));
    queue.push(ramp(20, 31), 2, RATE);
    queue.pull(out);
    expect([...out[0]!]).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect([...out[1]!]).toEqual([...out[0]!]);
});

it('plays mono on both channels', () => {
    const queue = new FrameQueue(RATE, 4);
    queue.push(Float32Array.from([0.1, 0.2, 0.3, 0.4, 0.5]), 1, RATE);
    const out = quantum(4);
    queue.pull(out);
    expect([...out[1]!]).toEqual([...out[0]!]);
    expect(out[0]![0]).toBeCloseTo(0.1);
});

it('goes quiet on an underrun and waits for the target again', () => {
    const queue = new FrameQueue(RATE, 10);
    queue.push(ramp(12), 2, RATE);
    const out = quantum();
    queue.pull(out);
    queue.pull(out);
    // Two frames left is under half the target, so the first is stretched before it runs dry.
    expect([...out[0]!]).toEqual([11, 11, 12, 0, 0, 0, 0, 0, 0, 0]);
    queue.push(ramp(5, 100), 2, RATE);
    queue.pull(out);
    expect([...out[0]!]).toEqual(Array(10).fill(0));
});

it('trims a growing backlog and stretches a shrinking one, a frame at a time', () => {
    const queue = new FrameQueue(RATE, 10);
    queue.push(ramp(40), 2, RATE);
    const out = quantum();
    queue.pull(out);
    // Over twice the target: one extra frame is dropped before the quantum.
    expect(out[0]![0]).toBe(2);
    expect(queue.buffered).toBe(29);

    const thin = new FrameQueue(RATE, 20);
    thin.push(ramp(21), 2, RATE);
    thin.pull(quantum(12));
    expect(thin.buffered).toBe(9);
    const stretched = quantum(5);
    thin.pull(stretched);
    // Under half the target: the first frame is played twice.
    expect([...stretched[0]!]).toEqual([13, 13, 14, 15, 16]);
});

it('drops the oldest frames when full, so latency stays bounded', () => {
    const queue = new FrameQueue(RATE, 5, 20);
    queue.push(ramp(30), 2, RATE);
    expect(queue.buffered).toBe(20);
    const out = quantum(1);
    queue.pull(out);
    expect(out[0]![0]).toBe(12);
});

it('resamples a different capture rate to its own', () => {
    const queue = new FrameQueue(RATE, 1, RATE * 4);
    queue.push(ramp(101), 2, RATE / 2);
    expect(queue.buffered).toBeGreaterThanOrEqual(199);
    expect(queue.buffered).toBeLessThanOrEqual(201);
});
