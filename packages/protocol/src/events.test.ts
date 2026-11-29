import { describe, expect, it } from 'vitest';
import { ackErr, ackOk, clientEvents } from './index';

describe('protocol', () => {
    it('validates ping input', () => {
        expect(clientEvents.ping.input.safeParse({ sentAt: 1 }).success).toBe(true);
        expect(clientEvents.ping.input.safeParse({ sentAt: 'x' }).success).toBe(false);
    });

    it('builds ack envelopes', () => {
        expect(ackOk(1)).toEqual({ ok: true, data: 1 });
        expect(ackErr('NOT_FOUND', 'nope')).toEqual({
            ok: false,
            error: { code: 'NOT_FOUND', message: 'nope' },
        });
    });
});
