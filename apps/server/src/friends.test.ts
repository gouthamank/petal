import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Friend, Presence, UserSummary } from '@petal/protocol';
import { strings } from '@petal/strings';
import {
    createTestApp,
    createUser,
    openSocket,
    type TestApp,
    type TestUser,
} from '#server-test/helpers';

let t: TestApp;
beforeAll(async () => {
    t = await createTestApp();
});
afterAll(() => t.close());
beforeEach(() => t.reset());

const sockets: Array<Awaited<ReturnType<typeof openSocket>>> = [];
afterEach(() => {
    for (const s of sockets.splice(0)) s.socket.disconnect();
});

const req = (
    u: TestUser,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    url: string,
    payload?: object,
) => t.app.http.inject({ method, url, headers: u.headers, payload });

const usernameOf = async (u: TestUser) =>
    (await req(u, 'GET', '/api/me')).json<{ username: string }>().username;
const friendsOf = async (u: TestUser) => (await req(u, 'GET', '/api/friends')).json<Friend[]>();
const until = async (check: () => boolean) => {
    for (let i = 0; i < 100 && !check(); i++) await new Promise((r) => setTimeout(r, 10));
    expect(check()).toBe(true);
};

describe('friends', () => {
    it('sends, accepts and removes a request, telling both sides live', async () => {
        const ada = await createUser(t, 'Ada');
        const bo = await createUser(t, 'Bo');
        const boSocket = await openSocket(t, bo.token);
        sockets.push(boSocket);

        const sent = await req(ada, 'POST', '/api/friends', {
            username: `@${await usernameOf(bo)}`,
        });
        expect(sent.statusCode).toBe(201);
        expect(sent.json<Friend>().status).toBe('outgoing');
        await until(() => boSocket.events.some(([e]) => e === 'friend:upserted'));
        expect((await friendsOf(bo))[0]).toMatchObject({
            status: 'incoming',
            user: { userId: ada.id },
        });

        const again = await req(ada, 'POST', '/api/friends', { username: await usernameOf(bo) });
        expect(again.statusCode).toBe(409);

        expect((await req(bo, 'POST', `/api/friends/${ada.id}/accept`)).statusCode).toBe(200);
        expect((await friendsOf(ada))[0]!.status).toBe('friend');

        expect((await req(bo, 'DELETE', `/api/friends/${ada.id}`)).statusCode).toBe(204);
        expect(await friendsOf(ada)).toEqual([]);
        await until(() => boSocket.events.some(([e]) => e === 'friend:removed'));
    });

    it('accepts automatically when both people ask', async () => {
        const ada = await createUser(t, 'Ada');
        const bo = await createUser(t, 'Bo');
        await req(ada, 'POST', '/api/friends', { username: await usernameOf(bo) });
        const back = await req(bo, 'POST', '/api/friends', { username: await usernameOf(ada) });
        expect(back.json<Friend>().status).toBe('friend');
    });

    it('refuses unknown names and yourself', async () => {
        const ada = await createUser(t, 'Ada');
        const unknown = await req(ada, 'POST', '/api/friends', { username: 'nobody.here' });
        expect(unknown.statusCode).toBe(404);
        expect(unknown.json().error.message).toBe(strings.friends.errors.notFound);
        const self = await req(ada, 'POST', '/api/friends', { username: await usernameOf(ada) });
        expect(self.statusCode).toBe(400);
    });

    it('lets friends message each other without a shared server and share presence', async () => {
        const ada = await createUser(t, 'Ada');
        const bo = await createUser(t, 'Bo');
        expect((await req(ada, 'POST', '/api/dms', { userIds: [bo.id] })).statusCode).toBe(403);

        const adaSocket = await openSocket(t, ada.token);
        sockets.push(adaSocket);
        await req(ada, 'POST', '/api/friends', { username: await usernameOf(bo) });
        const boSocket = await openSocket(t, bo.token);
        sockets.push(boSocket);
        await req(bo, 'POST', `/api/friends/${ada.id}/accept`);

        await until(() =>
            adaSocket.events.some(([e, p]) => e === 'presence' && (p as Presence).userId === bo.id),
        );
        const contacts = (await req(ada, 'GET', '/api/contacts')).json<UserSummary[]>();
        expect(contacts.map((c) => c.userId)).toEqual([bo.id]);
        expect((await req(ada, 'POST', '/api/dms', { userIds: [bo.id] })).statusCode).toBe(201);
    });
});

describe('profile changes', () => {
    it('reach people with a pending request or friendship', async () => {
        const ada = await createUser(t, 'Ada');
        const bo = await createUser(t, 'Bo');
        await req(ada, 'POST', '/api/friends', { username: await usernameOf(bo) });
        const adaSocket = await openSocket(t, ada.token);
        sockets.push(adaSocket);
        await t.app.http.inject({
            method: 'PATCH',
            url: '/api/me',
            headers: bo.headers,
            payload: { username: 'bo.renamed' },
        });
        await until(() =>
            adaSocket.events.some(
                ([e, p]) => e === 'friend:upserted' && (p as Friend).user.username === 'bo.renamed',
            ),
        );
        expect((await friendsOf(ada))[0]!.user.username).toBe('bo.renamed');
    });
});

describe('blocking', () => {
    it('ends the friendship and stops requests and messages both ways', async () => {
        const ada = await createUser(t, 'Ada');
        const bo = await createUser(t, 'Bo');
        await req(ada, 'POST', '/api/friends', { username: await usernameOf(bo) });
        await req(bo, 'POST', `/api/friends/${ada.id}/accept`);
        const dm = (await req(ada, 'POST', '/api/dms', { userIds: [bo.id] })).json<{
            id: string;
        }>();

        expect((await req(bo, 'PUT', `/api/blocks/${ada.id}`)).statusCode).toBe(204);
        expect(await friendsOf(ada)).toEqual([]);
        expect((await req(bo, 'GET', '/api/blocks')).json<UserSummary[]>()[0]!.userId).toBe(ada.id);

        const request = await req(ada, 'POST', '/api/friends', { username: await usernameOf(bo) });
        expect(request.statusCode).toBe(403);
        expect(request.json().error.message).toBe(strings.friends.errors.notAcceptingRequests);
        const dmRes = await req(ada, 'POST', '/api/dms', { userIds: [bo.id] });
        expect(dmRes.statusCode).toBe(403);
        expect(dmRes.json().error.message).toBe(strings.friends.errors.notAcceptingMessages);

        const adaSocket = await openSocket(t, ada.token);
        sockets.push(adaSocket);
        const send = await adaSocket.socket.emitWithAck('message:send', {
            channelId: dm.id,
            content: 'hello?',
            attachmentIds: [],
        });
        expect(send).toMatchObject({
            ok: false,
            error: { code: 'FORBIDDEN', message: strings.friends.errors.notAcceptingMessages },
        });

        await req(bo, 'DELETE', `/api/blocks/${ada.id}`);
        expect((await req(bo, 'GET', '/api/blocks')).json()).toEqual([]);
    });
});
