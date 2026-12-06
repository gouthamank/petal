import { afterEach, expect, it } from 'vitest';
import { captureStarted } from './screenAudio';

const channels: MessageChannel[] = [];
const channel = () => {
    const c = new MessageChannel();
    channels.push(c);
    return c;
};
afterEach(() => channels.splice(0).forEach((c) => (c.port1.close(), c.port2.close())));

it('takes the audio once the capture says it started', async () => {
    const { port1, port2 } = channel();
    port2.postMessage({ ready: true });
    expect(await captureStarted(port1)).toBe(true);
});

it('shares video only when the capture could not start', async () => {
    const { port1, port2 } = channel();
    port2.postMessage({ ready: false });
    expect(await captureStarted(port1)).toBe(false);
});

it('gives up on a capture that never answers', async () => {
    const { port1 } = channel();
    expect(await captureStarted(port1, 20)).toBe(false);
});
