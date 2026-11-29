import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { watchLevel, watchSpeaking } from './levels';
import { idleVoice, patchVoice, voice } from './store';

let queue: FrameRequestCallback[] = [];
const step = (n = 1) => {
    for (let i = 0; i < n; i++) {
        const run = queue;
        queue = [];
        run.forEach((cb) => cb(0));
    }
};

beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => queue.push(cb));
    vi.stubGlobal('cancelAnimationFrame', () => {
        queue = [];
    });
    voice.set(idleVoice);
});
afterEach(() => vi.unstubAllGlobals());

it('rises fast and falls slowly from server levels', () => {
    const seen: number[] = [];
    const stop = watchLevel('u2', (level) => seen.push(level));

    patchVoice({ speaking: { u2: -20 } });
    step(3);
    expect(seen.at(-1)).toBeGreaterThan(0.85);

    patchVoice({ speaking: {} });
    step(1);
    const afterOne = seen.at(-1)!;
    expect(afterOne).toBeGreaterThan(0.8);
    step(60);
    expect(seen.at(-1)).toBeLessThan(afterOne / 10);
    stop();
    step(1);
    expect(queue).toHaveLength(0);
});

it('reports speaking with hysteresis so brief dips do not flicker', () => {
    const changes: boolean[] = [];
    const stop = watchSpeaking('u3', (speaking) => changes.push(speaking));
    expect(changes).toEqual([false]);

    patchVoice({ speaking: { u3: -30 } });
    step(3);
    expect(changes).toEqual([false, true]);

    patchVoice({ speaking: {} });
    step(2);
    patchVoice({ speaking: { u3: -30 } });
    step(2);
    expect(changes).toEqual([false, true]);

    patchVoice({ speaking: {} });
    step(80);
    expect(changes).toEqual([false, true, false]);
    stop();
});
