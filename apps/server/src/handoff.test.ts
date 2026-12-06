import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { PROTOCOL, PROTOCOL_HEADER } from '@petal/protocol';
import { createHandoffs } from '#server/services/handoffs';
import { createTestApp, linkIn, type TestApp } from '#server-test/helpers';

const client = { [PROTOCOL_HEADER]: String(PROTOCOL) };
const cookiesFrom = (header: string | string[] | undefined) =>
    [header ?? []]
        .flat()
        .map((c) => c.split(';')[0])
        .join('; ');

let t: TestApp;
// With the protocol gate on, as in production: the browser opens these routes without the header.
beforeAll(async () => (t = await createTestApp({ MIN_PROTOCOL_OVERRIDE: '1' })));
afterAll(() => t.close());
beforeEach(() => t.reset());

async function signUpFromDesktop() {
    await t.app.http.inject({
        method: 'POST',
        url: '/api/auth/sign-up/email',
        headers: client,
        payload: {
            email: 'ada@example.com',
            password: 'correct-horse',
            name: 'Ada',
            callbackURL: '/api/desktop/verified',
        },
    });
    const verify = await t.app.http.inject({ method: 'GET', url: linkIn(t.mails.at(-1)!) });
    return verify;
}

it('verifies, then hands the browser session to the desktop app and sees it arrive', async () => {
    const verify = await signUpFromDesktop();
    expect(verify.statusCode).toBe(302);
    expect(verify.headers.location).toBe('/api/desktop/verified');
    const cookie = cookiesFrom(verify.headers['set-cookie']);

    const landing = await t.app.http.inject({
        method: 'GET',
        url: '/api/desktop/verified',
        headers: { cookie },
    });
    expect(landing.statusCode).toBe(200);
    expect(landing.headers['content-type']).toContain('text/html');
    const handoff = landing.body.match(/\/api\/desktop\/open\?h=([\w-]+)/)?.[1];
    expect(handoff).toBeTruthy();

    const status = () =>
        t.app.http
            .inject({ method: 'GET', url: `/api/desktop/handoff/${handoff}` })
            .then((r) => r.json());
    expect(await status()).toEqual({ done: false });

    // Each press of "Open Petal" gets a fresh token.
    const first = await t.app.http.inject({
        method: 'GET',
        url: `/api/desktop/open?h=${handoff}`,
        headers: { cookie },
    });
    const second = await t.app.http.inject({
        method: 'GET',
        url: `/api/desktop/open?h=${handoff}`,
        headers: { cookie },
    });
    expect(first.headers.location).toMatch(/^petal:\/\/auth\/callback\?ott=/);
    expect(second.headers.location).not.toBe(first.headers.location);

    const ott = new URL(second.headers.location as string).searchParams.get('ott');
    const redeemed = await t.app.http.inject({
        method: 'POST',
        url: '/api/auth/one-time-token/verify',
        headers: client,
        payload: { token: ott },
    });
    expect(redeemed.statusCode).toBe(200);
    expect(await status()).toEqual({ done: true });
});

it('shows a way back to sign in when the link failed or there is no session', async () => {
    const failed = await t.app.http.inject({
        method: 'GET',
        url: '/api/desktop/verified?error=INVALID_TOKEN',
    });
    expect(failed.statusCode).toBe(200);
    expect(failed.body).toContain('/sign-in');
    expect(failed.body).not.toContain('/api/desktop/open');

    const noSession = await t.app.http.inject({ method: 'GET', url: '/api/desktop/verified' });
    expect(noSession.body).toContain('/sign-in');

    const unknown = await t.app.http.inject({ method: 'GET', url: '/api/desktop/open?h=nope' });
    expect(unknown.statusCode).toBe(200);
    expect(unknown.headers.location).toBeUndefined();
});

it('forgets handoffs after a while', () => {
    let now = 0;
    const handoffs = createHandoffs(() => now);
    const id = handoffs.create();
    expect(handoffs.issued(id, 'tok')).toBe(true);
    handoffs.used('tok');
    expect(handoffs.done(id)).toBe(true);
    now = 16 * 60_000;
    expect(handoffs.done(id)).toBeNull();
    expect(handoffs.issued(id, 'tok2')).toBe(false);
});
