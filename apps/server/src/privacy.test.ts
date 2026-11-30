import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Friend, Invite, Me, ServerSummary, UserSummary } from '@petal/protocol';
import { strings } from '@petal/strings';
import { createTestApp, createUser, type TestApp, type TestUser } from '#server-test/helpers';

let t: TestApp;
beforeAll(async () => {
    t = await createTestApp();
});
afterAll(() => t.close());
beforeEach(() => t.reset());

const e = strings.friends.errors;
const req = (
    u: TestUser,
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    url: string,
    payload?: object,
) => t.app.http.inject({ method, url, headers: u.headers, payload });
const me = async (u: TestUser) => (await req(u, 'GET', '/api/me')).json<Me>();
const setPrivacy = (u: TestUser, patch: object) => req(u, 'PATCH', '/api/me/privacy', patch);
const befriend = async (a: TestUser, b: TestUser) => {
    await req(a, 'POST', '/api/friends', { username: (await me(b)).username });
    await req(b, 'POST', `/api/friends/${a.id}/accept`);
};
const shareServer = async (owner: TestUser, ...others: TestUser[]) => {
    const server = (
        await req(owner, 'POST', '/api/servers', { name: 'Garden' })
    ).json<ServerSummary>();
    const invite = (
        await req(owner, 'POST', `/api/servers/${server.id}/invites`, {})
    ).json<Invite>();
    for (const o of others) await req(o, 'POST', `/api/invites/${invite.code}/accept`);
};

it('defaults to open settings and saves changes', async () => {
    const ada = await createUser(t, 'Ada');
    expect((await me(ada)).privacy).toEqual({
        dmPolicy: 'servers',
        friendRequestPolicy: 'everyone',
        activityPolicy: 'friends',
    });
    const res = await setPrivacy(ada, { dmPolicy: 'friends' });
    expect(res.json<Me>().privacy.dmPolicy).toBe('friends');
    expect((await setPrivacy(ada, { dmPolicy: 'everyone' })).statusCode).toBe(400);
});

describe('who can DM me', () => {
    it('friends only keeps server members out but lets friends in', async () => {
        const ada = await createUser(t, 'Ada');
        const bo = await createUser(t, 'Bo');
        const cy = await createUser(t, 'Cy');
        await shareServer(ada, bo, cy);
        await befriend(ada, cy);
        await setPrivacy(ada, { dmPolicy: 'friends' });

        const contacts = (await req(bo, 'GET', '/api/contacts')).json<UserSummary[]>();
        expect(contacts.map((c) => c.userId)).not.toContain(ada.id);
        const refused = await req(bo, 'POST', '/api/dms', { userIds: [ada.id] });
        expect(refused.statusCode).toBe(403);
        expect(refused.json().error.message).toBe(e.notAcceptingMessages);
        expect((await req(cy, 'POST', '/api/dms', { userIds: [ada.id] })).statusCode).toBe(201);
    });

    it('nobody refuses new conversations, even from friends', async () => {
        const ada = await createUser(t, 'Ada');
        const bo = await createUser(t, 'Bo');
        await befriend(ada, bo);
        await setPrivacy(ada, { dmPolicy: 'nobody' });
        expect((await req(bo, 'POST', '/api/dms', { userIds: [ada.id] })).statusCode).toBe(403);
    });
});

describe('who can send me friend requests', () => {
    const ask = async (from: TestUser, to: TestUser) =>
        req(from, 'POST', '/api/friends', { username: (await me(to)).username });

    it('nobody refuses with the same wording as a block', async () => {
        const ada = await createUser(t, 'Ada');
        const bo = await createUser(t, 'Bo');
        await setPrivacy(ada, { friendRequestPolicy: 'nobody' });
        const res = await ask(bo, ada);
        expect(res.statusCode).toBe(403);
        expect(res.json().error.message).toBe(e.notAcceptingRequests);
    });

    it('people in my servers only', async () => {
        const ada = await createUser(t, 'Ada');
        const bo = await createUser(t, 'Bo');
        const stranger = await createUser(t, 'Stranger');
        await shareServer(ada, bo);
        await setPrivacy(ada, { friendRequestPolicy: 'servers' });
        expect((await ask(stranger, ada)).statusCode).toBe(403);
        expect((await ask(bo, ada)).statusCode).toBe(201);
    });

    it('friends of friends only, and their own pending request still goes through', async () => {
        const ada = await createUser(t, 'Ada');
        const bo = await createUser(t, 'Bo');
        const cy = await createUser(t, 'Cy');
        await befriend(ada, bo);
        await setPrivacy(cy, { friendRequestPolicy: 'friendsOfFriends' });
        expect((await ask(ada, cy)).statusCode).toBe(403);
        await befriend(cy, bo);
        expect((await ask(ada, cy)).statusCode).toBe(201);

        const dee = await createUser(t, 'Dee');
        await setPrivacy(dee, { friendRequestPolicy: 'nobody' });
        await ask(dee, ada);
        expect((await ask(ada, dee)).json<Friend>().status).toBe('friend');
    });
});

it('hides my calls from friends when activity is off', async () => {
    const ada = await createUser(t, 'Ada');
    const bo = await createUser(t, 'Bo');
    await befriend(ada, bo);
    const view = async () => (await req(bo, 'GET', '/api/friends')).json<Friend[]>()[0]!;
    expect((await view()).sharesActivity).toBe(true);
    await setPrivacy(ada, { activityPolicy: 'nobody' });
    expect((await view()).sharesActivity).toBe(false);
});
