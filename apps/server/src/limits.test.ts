import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ServerDetail, ServerSummary } from '@petal/protocol';
import { createLimiter } from '#server/services/limits';
import { LIMITS } from '#server/socket/register';
import { createTestApp, createUser, openSocket, type TestApp } from '#server-test/helpers';

describe('token buckets', () => {
    it('lets a burst through, refuses the rest and refills over time', () => {
        let now = 0;
        const limits = createLimiter({ now: () => now });
        for (let i = 0; i < 10; i++) expect(limits.take('u', 'send')).toBe(true);
        expect(limits.take('u', 'send')).toBe(false);
        now += 499;
        expect(limits.take('u', 'send')).toBe(false);
        now += 1;
        expect(limits.take('u', 'send')).toBe(true);
        expect(limits.take('other', 'send')).toBe(true);
        limits.close();
    });

    it('keeps nudges to one per ten seconds in each conversation', () => {
        let now = 0;
        const limits = createLimiter({ now: () => now });
        expect(limits.take('u:c1', 'nudge')).toBe(true);
        expect(limits.take('u:c1', 'nudge')).toBe(false);
        expect(limits.take('u:c2', 'nudge')).toBe(true);
        now += 10_000;
        expect(limits.take('u:c1', 'nudge')).toBe(true);
        limits.close();
    });

    it('never limits voice signalling, which bursts while a call sets up', () => {
        const signalling = Object.keys(LIMITS).filter(
            (e) => e.startsWith('voice:') && e !== 'voice:join',
        );
        expect(signalling).toEqual([]);
    });
});

describe('enforced', () => {
    let t: TestApp;
    beforeAll(async () => {
        t = await createTestApp({ RATE_LIMITS: 'on' });
    });
    afterAll(() => t.close());
    beforeEach(() => t.reset());

    it('refuses the eleventh quick message, then takes one after a refill', async () => {
        const owner = await createUser(t, 'Owner');
        const server = (
            await t.app.http.inject({
                method: 'POST',
                url: '/api/servers',
                headers: owner.headers,
                payload: { name: 'Garden' },
            })
        ).json<ServerSummary>();
        const detail = (
            await t.app.http.inject({
                method: 'GET',
                url: `/api/servers/${server.id}`,
                headers: owner.headers,
            })
        ).json<ServerDetail>();
        const channelId = detail.channels.find((c) => c.type === 'text')!.id;
        const { socket } = await openSocket(t, owner.token);
        const send = (n: number) =>
            socket.emitWithAck('message:send', {
                channelId,
                content: `seed ${n}`,
                nonce: `${n}`.padStart(32, '0'),
            });

        const results = await Promise.all(Array.from({ length: 11 }, (_, i) => send(i)));
        expect(results.filter((r) => r.ok)).toHaveLength(10);
        expect(results.find((r) => !r.ok)).toMatchObject({ error: { code: 'RATE_LIMITED' } });

        await new Promise((r) => setTimeout(r, 600));
        expect(await send(99)).toMatchObject({ ok: true });
        socket.close();
    });

    it('answers an upload burst with 429', async () => {
        const owner = await createUser(t, 'Owner');
        const boundary = 'b0und';
        const upload = () =>
            t.app.http.inject({
                method: 'POST',
                url: '/api/me/avatar',
                headers: {
                    ...owner.headers,
                    'content-type': `multipart/form-data; boundary=${boundary}`,
                },
                payload: `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.txt"\r\nContent-Type: text/plain\r\n\r\nx\r\n--${boundary}--\r\n`,
            });
        const statuses: number[] = [];
        for (let i = 0; i < 21; i++) statuses.push((await upload()).statusCode);
        expect(statuses.slice(0, 20)).not.toContain(429);
        expect(statuses[20]).toBe(429);
    });
});
