import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest';
import { PROTOCOL } from '@petal/protocol';
import { createTestApp, createUser, openSocket, type TestApp } from '#server-test/helpers';

const MIN = PROTOCOL;
let t: TestApp;
const sockets: Array<{ close(): void }> = [];

beforeAll(async () => {
    t = await createTestApp({ MIN_PROTOCOL_OVERRIDE: String(MIN) });
});
afterAll(() => t.close());
beforeEach(() => t.reset());
afterEach(() => {
    sockets.forEach((s) => s.close());
    sockets.length = 0;
});

it('accepts a supported client and tells it the protocol range', async () => {
    const user = await createUser(t, 'Ada');
    const s = await openSocket(t, user.token, MIN);
    sockets.push(s.socket);
    expect(s.ready).toMatchObject({ protocol: PROTOCOL, minProtocol: MIN });
});

it('turns away sockets that are too old or say nothing', async () => {
    const user = await createUser(t, 'Ada');
    for (const protocol of [MIN - 1, null]) {
        const err = await openSocket(t, user.token, protocol).then(
            (s) => {
                s.socket.close();
                return null;
            },
            (e: Error & { data?: unknown }) => e,
        );
        expect(err?.message).toBe('UPGRADE_REQUIRED');
        expect(err?.data).toEqual({ min: MIN, latest: PROTOCOL });
    }
});

it('answers old REST clients with 426 and leaves health, files and auth links alone', async () => {
    const user = await createUser(t, 'Ada');
    const old = await t.app.http.inject({
        method: 'GET',
        url: '/api/me',
        headers: { authorization: user.headers.authorization },
    });
    expect(old.statusCode).toBe(426);
    expect(old.json()).toEqual({
        error: { code: 'UPGRADE_REQUIRED', message: expect.any(String) },
    });

    const current = await t.app.http.inject({
        method: 'GET',
        url: '/api/me',
        headers: user.headers,
    });
    expect(current.statusCode).toBe(200);

    expect((await t.app.http.inject({ method: 'GET', url: '/api/health' })).statusCode).toBe(200);
    expect(
        (await t.app.http.inject({ method: 'GET', url: '/api/files/missing.png' })).statusCode,
    ).not.toBe(426);
    expect(
        (await t.app.http.inject({ method: 'GET', url: '/api/auth/verify-email?token=x' }))
            .statusCode,
    ).not.toBe(426);
    expect(
        (await t.app.http.inject({ method: 'POST', url: '/api/auth/sign-in/email', payload: {} }))
            .statusCode,
    ).toBe(426);
});
