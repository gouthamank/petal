import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as connect, type Socket } from 'socket.io-client';
import type { AddressInfo } from 'node:net';
import type { ClientToServerEvents, ServerToClientEvents } from '@petal/protocol';
import { buildApp, type App } from './app';
import { loadEnv } from './env';

let app: App;
let client: Socket<ServerToClientEvents, ClientToServerEvents>;

beforeAll(async () => {
    app = await buildApp(loadEnv({}));
    await app.http.listen({ port: 0, host: '127.0.0.1' });
    const { port } = app.http.server.address() as AddressInfo;
    client = connect(`http://127.0.0.1:${port}`, { transports: ['websocket'] });
});

afterAll(async () => {
    client.close();
    await app.http.close();
});

describe('server', () => {
    it('serves health', async () => {
        const res = await app.http.inject({ method: 'GET', url: '/api/health' });
        expect(res.json()).toMatchObject({ ok: true });
    });

    it('answers ping with an ok ack', async () => {
        const res = await client.emitWithAck('ping', { sentAt: 42 });
        expect(res.ok && res.data.sentAt).toBe(42);
    });

    it('rejects invalid payloads with BAD_REQUEST', async () => {
        const res = await client.emitWithAck('ping', { sentAt: 'nope' } as never);
        expect(res.ok ? null : res.error.code).toBe('BAD_REQUEST');
    });
});
