import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { PROTOCOL } from '@petal/protocol';
import { createTestApp, createUser, type TestApp } from '#server-test/helpers';

let t: TestApp;
beforeAll(async () => {
    t = await createTestApp({ RATE_LIMITS: 'on' });
});
afterAll(() => t.close());
beforeEach(() => t.reset());

const report = (headers: Record<string, string> = {}, message = 'boom') =>
    t.app.http.inject({
        method: 'POST',
        url: '/api/client-errors',
        headers,
        payload: {
            message,
            stack: 'x'.repeat(20_000),
            source: 'boundary',
            url: 'http://petal.test/servers/s1',
            appVersion: 'web',
            protocol: PROTOCOL,
            platform: 'web-mac',
        },
    });

it('logs a report from a signed-in client and trims long fields', async () => {
    const ada = await createUser(t, 'Ada');
    const res = await report(ada.headers, 'm'.repeat(5000));
    expect(res.statusCode).toBe(204);
    const line = t.logs.map((l) => JSON.parse(l)).find((l) => l.msg === 'client error');
    expect(line.userId).toBe(ada.id);
    expect(line.clientError.message).toHaveLength(2048);
    expect(line.clientError.stack).toHaveLength(8192);
});

it('takes reports without a session or a protocol header, up to ten a minute', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) statuses.push((await report({}, `crash ${i}`)).statusCode);
    expect(statuses.slice(0, 10)).toEqual(Array(10).fill(204));
    expect(statuses[10]).toBe(429);
    expect(t.logs.filter((l) => l.includes('"client error"'))).toHaveLength(10);
});
