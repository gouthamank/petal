import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { strings } from '@petal/strings';
import { createTestApp, linkIn, signUpVerified, type TestApp } from '#server-test/helpers';

let t: TestApp;

beforeAll(async () => {
    t = await createTestApp();
});
afterAll(() => t.close());
beforeEach(() => t.reset());

const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

describe('accounts', () => {
    it('requires email verification before sign-in', async () => {
        await t.app.http.inject({
            method: 'POST',
            url: '/api/auth/sign-up/email',
            payload: { email: 'bob@example.com', password: 'correct-horse', name: 'Bob' },
        });
        expect(t.mails).toHaveLength(1);
        expect(t.mails[0]!.subject).toBe(strings.email.verify.subject);

        const res = await t.app.http.inject({
            method: 'POST',
            url: '/api/auth/sign-in/email',
            payload: { email: 'bob@example.com', password: 'correct-horse' },
        });
        expect(res.statusCode).toBe(403);
    });

    it('answers a taken email like a new one and mails only the owner', async () => {
        const signUp = (name: string, email: string) =>
            t.app.http.inject({
                method: 'POST',
                url: '/api/auth/sign-up/email',
                payload: { email, password: 'other-horse!', name },
            });
        await signUpVerified(t, 'ada@example.com');
        t.mails.length = 0;
        const fresh = await signUp('Eve', 'eve@example.com');
        const taken = await signUp('Eve', 'ada@example.com');
        expect(taken.statusCode).toBe(fresh.statusCode);
        expect(Object.keys(taken.json()).sort()).toEqual(Object.keys(fresh.json()).sort());
        await expect
            .poll(() => t.mails.find((m) => m.to === 'ada@example.com')?.subject)
            .toBe(strings.email.existingAccount.subject);

        await signUp('Bob', 'bob@example.com');
        t.mails.length = 0;
        await signUp('Bob', 'bob@example.com');
        await expect
            .poll(() => t.mails.find((m) => m.to === 'bob@example.com')?.subject)
            .toBe(strings.email.verify.subject);
    });

    it('signs in after verification and serves /api/me over bearer auth', async () => {
        const token = await signUpVerified(t);
        const me = await t.app.http.inject({
            method: 'GET',
            url: '/api/me',
            headers: bearer(token),
        });
        expect(me.json()).toMatchObject({
            name: 'Ada',
            email: 'ada@example.com',
            emailVerified: true,
        });
    });

    it('rejects /api/me without a session', async () => {
        const res = await t.app.http.inject({ method: 'GET', url: '/api/me' });
        expect(res.statusCode).toBe(401);
        expect(res.json().error.code).toBe('UNAUTHORIZED');
    });

    it('updates the display name', async () => {
        const token = await signUpVerified(t);
        const res = await t.app.http.inject({
            method: 'PATCH',
            url: '/api/me',
            headers: bearer(token),
            payload: { name: '  Ada L  ' },
        });
        expect(res.json().name).toBe('Ada L');
        const bad = await t.app.http.inject({
            method: 'PATCH',
            url: '/api/me',
            headers: bearer(token),
            payload: { name: '' },
        });
        expect(bad.statusCode).toBe(400);
    });

    it('resets a forgotten password', async () => {
        await signUpVerified(t);
        t.mails.length = 0;
        await t.app.http.inject({
            method: 'POST',
            url: '/api/auth/request-password-reset',
            payload: {
                email: 'ada@example.com',
                redirectTo: 'http://localhost:5173/reset-password',
            },
        });
        const callback = await t.app.http.inject({ method: 'GET', url: linkIn(t.mails[0]!) });
        const token = new URL(callback.headers.location as string).searchParams.get('token');
        expect(token).toBeTruthy();

        const reset = await t.app.http.inject({
            method: 'POST',
            url: '/api/auth/reset-password',
            payload: { token, newPassword: 'battery-staple' },
        });
        expect(reset.statusCode).toBe(200);

        const signIn = await t.app.http.inject({
            method: 'POST',
            url: '/api/auth/sign-in/email',
            payload: { email: 'ada@example.com', password: 'battery-staple' },
        });
        expect(signIn.statusCode).toBe(200);
    });

    it('stores and serves an uploaded avatar', async () => {
        const token = await signUpVerified(t);
        const png = Buffer.from('89504e470d0a1a0a', 'hex');
        const boundary = 'petalboundary';
        const payload = Buffer.concat([
            Buffer.from(
                `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.png"\r\nContent-Type: image/png\r\n\r\n`,
            ),
            png,
            Buffer.from(`\r\n--${boundary}--\r\n`),
        ]);
        const res = await t.app.http.inject({
            method: 'POST',
            url: '/api/me/avatar',
            headers: {
                ...bearer(token),
                'content-type': `multipart/form-data; boundary=${boundary}`,
            },
            payload,
        });
        const { image } = res.json();
        expect(image).toMatch(/^\/api\/files\/avatars\/.+\.png$/);

        const file = await t.app.http.inject({ method: 'GET', url: image });
        expect(file.headers['content-type']).toBe('image/png');
        expect(file.rawPayload.equals(png)).toBe(true);
    });

    it('lists no OAuth providers when none are configured', async () => {
        const res = await t.app.http.inject({ method: 'GET', url: '/api/config' });
        expect(res.json()).toEqual({ providers: [], appUrl: 'http://localhost:5173' });
    });
});

describe('usernames', () => {
    const signUp = (payload: Record<string, string>) =>
        t.app.http.inject({
            method: 'POST',
            url: '/api/auth/sign-up/email',
            payload: { password: 'correct-horse', name: 'Ada', ...payload },
        });
    const me = (token: string) =>
        t.app.http.inject({ method: 'GET', url: '/api/me', headers: bearer(token) });
    const available = (name: string, token?: string) =>
        t.app.http
            .inject({
                method: 'GET',
                url: `/api/usernames/${encodeURIComponent(name)}`,
                headers: token ? bearer(token) : {},
            })
            .then((r) => r.json().available as boolean);

    it('keeps the chosen username, lowercased, and refuses taken or malformed ones', async () => {
        expect((await signUp({ email: 'ada@example.com', username: 'Ada.L' })).statusCode).toBe(
            200,
        );
        const taken = await signUp({ email: 'eve@example.com', username: 'ADA.l' });
        expect(taken.statusCode).toBe(400);
        expect(taken.json().message).toBe(strings.auth.username.taken);
        expect((await signUp({ email: 'bob@example.com', username: 'no spaces' })).statusCode).toBe(
            400,
        );
        expect(await available('ada.l')).toBe(false);
        expect(await available('someone.else')).toBe(true);
        expect(await available('x')).toBe(false);
    });

    it('generates a unique username when none is given', async () => {
        const first = await signUpVerified(t, 'olive@example.com', 'correct-horse', 'Olive Hart');
        const second = await signUpVerified(t, 'olive2@example.com', 'correct-horse', 'Olive Hart');
        const a = (await me(first)).json().username;
        const b = (await me(second)).json().username;
        expect(a).toBe('olivehart');
        expect(b).toMatch(/^olivehart\d+$/);
    });

    it('changes the username once a day and never to a taken one', async () => {
        const ada = await signUpVerified(t, 'ada@example.com');
        const eve = await signUpVerified(t, 'eve@example.com', 'correct-horse', 'Eve');
        const patch = (token: string, username: string) =>
            t.app.http.inject({
                method: 'PATCH',
                url: '/api/me',
                headers: bearer(token),
                payload: { username },
            });
        expect(await available((await me(ada)).json().username, ada)).toBe(true);

        const renamed = await patch(ada, 'Countess');
        expect(renamed.statusCode).toBe(200);
        expect(renamed.json().username).toBe('countess');
        expect((await patch(eve, 'countess')).statusCode).toBe(409);
        const again = await patch(ada, 'countess.two');
        expect(again.statusCode).toBe(409);
        expect(again.json().error.message).toBe(strings.auth.username.cooldown);
    });
});
