import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as connect, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@petal/protocol';
import { createTestApp, signUpVerified, type TestApp } from '#server-test/helpers';

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let t: TestApp;
let token: string;

beforeAll(async () => {
    t = await createTestApp();
    await t.reset();
    token = await signUpVerified(t);
});
afterAll(() => t.close());

const open = (auth: Record<string, string> = {}): ClientSocket =>
    connect(t.url, { transports: ['websocket'], auth, reconnection: false });

describe('server', () => {
    it('serves health', async () => {
        const res = await t.app.http.inject({ method: 'GET', url: '/api/health' });
        expect(res.json()).toMatchObject({ ok: true });
    });

    it('rejects sockets without a session', async () => {
        const socket = open();
        const err = await new Promise<Error>((resolve) => socket.on('connect_error', resolve));
        expect(err.message).toBe('UNAUTHORIZED');
        socket.close();
    });

    it('rejects sockets from origins outside the allowlist', async () => {
        const socket = connect(t.url, {
            transports: ['websocket'],
            auth: { token },
            reconnection: false,
            extraHeaders: { origin: 'https://evil.example' },
        });
        await new Promise((resolve) => socket.on('connect_error', resolve));
        expect(socket.connected).toBe(false);
        socket.close();

        const allowed = connect(t.url, {
            transports: ['websocket'],
            auth: { token },
            reconnection: false,
            extraHeaders: { origin: 'app://petal' },
        });
        await new Promise((resolve) => allowed.on('ready', resolve));
        allowed.close();
    });

    it('accepts bearer sockets and validates payloads', async () => {
        const socket = open({ token });
        await new Promise((resolve) => socket.on('ready', resolve));

        const ok = await socket.emitWithAck('ping', { sentAt: 42 });
        expect(ok.ok && ok.data.sentAt).toBe(42);

        const bad = await socket.emitWithAck('ping', { sentAt: 'nope' } as never);
        expect(bad.ok ? null : bad.error.code).toBe('BAD_REQUEST');
        socket.close();
    });
});

describe('json bodies', () => {
    it('treats an empty JSON body as no body and rejects malformed JSON', async () => {
        const empty = await t.app.http.inject({
            method: 'POST',
            url: '/api/servers',
            headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
            payload: '',
        });
        expect(empty.statusCode).toBe(400);
        expect(empty.json().error.message).not.toMatch(/empty/i);

        const malformed = await t.app.http.inject({
            method: 'POST',
            url: '/api/servers',
            headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
            payload: '{nope',
        });
        expect(malformed.json().error).toEqual({
            code: 'BAD_REQUEST',
            message: 'Invalid JSON body',
        });
    });
});
