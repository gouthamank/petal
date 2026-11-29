import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Channel, Invite, Member, ServerDetail, ServerSummary } from '@petal/protocol';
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

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

async function call<T = unknown>(as: TestUser, method: Method, url: string, payload?: object) {
    const res = await t.app.http.inject({ method, url, headers: as.headers, payload });
    return { status: res.statusCode, body: (res.body ? res.json() : null) as T };
}

async function serverWithMember() {
    const owner = await createUser(t, 'Owner');
    const member = await createUser(t, 'Member');
    const { body: server } = await call<ServerSummary>(owner, 'POST', '/api/servers', {
        name: 'Garden',
    });
    const { body: invite } = await call<Invite>(
        owner,
        'POST',
        `/api/servers/${server.id}/invites`,
        {},
    );
    await call(member, 'POST', `/api/invites/${invite.code}/accept`);
    return { owner, member, server, invite };
}

describe('servers', () => {
    it('creates a server with default channels and owner role', async () => {
        const owner = await createUser(t, 'Owner');
        const created = await call<ServerSummary>(owner, 'POST', '/api/servers', {
            name: '  Garden ',
        });
        expect(created.status).toBe(201);
        expect(created.body).toMatchObject({ name: 'Garden', role: 'owner', ownerId: owner.id });

        const { body: detail } = await call<ServerDetail>(
            owner,
            'GET',
            `/api/servers/${created.body.id}`,
        );
        expect(detail.channels.map((c) => [c.type, c.name])).toEqual([
            ['text', 'general'],
            ['voice', 'Lounge'],
        ]);

        const { body: list } = await call<ServerSummary[]>(owner, 'GET', '/api/servers');
        expect(list).toHaveLength(1);
    });

    it('hides servers from non-members', async () => {
        const owner = await createUser(t, 'Owner');
        const stranger = await createUser(t, 'Stranger');
        const { body: server } = await call<ServerSummary>(owner, 'POST', '/api/servers', {
            name: 'Garden',
        });
        expect((await call(stranger, 'GET', `/api/servers/${server.id}`)).status).toBe(404);
    });

    it('enforces roles for channel management and deletion', async () => {
        const { owner, member, server } = await serverWithMember();

        const denied = await call(member, 'POST', `/api/servers/${server.id}/channels`, {
            type: 'text',
            name: 'x',
        });
        expect(denied.status).toBe(403);

        await call(owner, 'PATCH', `/api/servers/${server.id}/members/${member.id}`, {
            role: 'admin',
        });
        const created = await call<Channel>(member, 'POST', `/api/servers/${server.id}/channels`, {
            type: 'text',
            name: 'Show And Tell',
        });
        expect(created.status).toBe(201);
        expect(created.body).toMatchObject({ name: 'show-and-tell', position: 1 });

        expect((await call(member, 'DELETE', `/api/servers/${server.id}`)).status).toBe(403);
        expect((await call(owner, 'DELETE', `/api/servers/${server.id}`)).status).toBe(204);
    });

    it('renames, re-topics and reorders channels', async () => {
        const owner = await createUser(t, 'Owner');
        const { body: server } = await call<ServerSummary>(owner, 'POST', '/api/servers', {
            name: 'Garden',
        });
        const { body: extra } = await call<Channel>(
            owner,
            'POST',
            `/api/servers/${server.id}/channels`,
            {
                type: 'text',
                name: 'random',
            },
        );
        const renamed = await call<Channel>(owner, 'PATCH', `/api/channels/${extra.id}`, {
            name: 'Off Topic',
            topic: 'anything goes',
        });
        expect(renamed.body).toMatchObject({ name: 'off-topic', topic: 'anything goes' });

        const { body: detail } = await call<ServerDetail>(
            owner,
            'GET',
            `/api/servers/${server.id}`,
        );
        const reversed = [...detail.channels].reverse().map((c) => c.id);
        const { body: ordered } = await call<Channel[]>(
            owner,
            'PUT',
            `/api/servers/${server.id}/channels/order`,
            { channelIds: reversed },
        );
        const texts = ordered.filter((c) => c.type === 'text').map((c) => c.name);
        expect(texts).toEqual(['off-topic', 'general']);

        const bad = await call(owner, 'PUT', `/api/servers/${server.id}/channels/order`, {
            channelIds: [extra.id],
        });
        expect(bad.status).toBe(400);
    });

    it('limits invites by uses and expiry, and revokes them', async () => {
        const owner = await createUser(t, 'Owner');
        const a = await createUser(t, 'A');
        const b = await createUser(t, 'B');
        const { body: server } = await call<ServerSummary>(owner, 'POST', '/api/servers', {
            name: 'Garden',
        });
        const { body: invite } = await call<Invite>(
            owner,
            'POST',
            `/api/servers/${server.id}/invites`,
            {
                maxUses: 1,
                expiresInHours: 1,
            },
        );

        const preview = await t.app.http.inject({
            method: 'GET',
            url: `/api/invites/${invite.code}`,
        });
        expect(preview.json()).toMatchObject({ server: { name: 'Garden' }, memberCount: 1 });

        expect((await call(a, 'POST', `/api/invites/${invite.code}/accept`)).status).toBe(200);
        expect((await call(a, 'POST', `/api/invites/${invite.code}/accept`)).status).toBe(200);
        expect((await call(b, 'POST', `/api/invites/${invite.code}/accept`)).status).toBe(404);

        const { body: second } = await call<Invite>(
            owner,
            'POST',
            `/api/servers/${server.id}/invites`,
            {},
        );
        expect((await call(owner, 'DELETE', `/api/invites/${second.code}`)).status).toBe(204);
        expect((await call(b, 'POST', `/api/invites/${second.code}/accept`)).status).toBe(404);
    });

    it('lets members leave but not owners, and only higher roles kick', async () => {
        const { owner, member, server } = await serverWithMember();
        expect((await call(owner, 'POST', `/api/servers/${server.id}/leave`)).status).toBe(400);
        expect(
            (await call(member, 'DELETE', `/api/servers/${server.id}/members/${owner.id}`)).status,
        ).toBe(403);
        expect(
            (await call(owner, 'DELETE', `/api/servers/${server.id}/members/${member.id}`)).status,
        ).toBe(204);

        const { body: members } = await call<Member[]>(
            owner,
            'GET',
            `/api/servers/${server.id}/members`,
        );
        expect(members.map((m) => m.role)).toEqual(['owner']);
    });
});

describe('realtime', () => {
    it('pushes joins and channel changes to members', async () => {
        const owner = await createUser(t, 'Owner');
        const joiner = await createUser(t, 'Joiner');
        const ownerSocket = await openSocket(t, owner.token);
        const { body: server } = await call<ServerSummary>(owner, 'POST', '/api/servers', {
            name: 'Garden',
        });
        const { body: invite } = await call<Invite>(
            owner,
            'POST',
            `/api/servers/${server.id}/invites`,
            {},
        );

        const joinerSocket = await openSocket(t, joiner.token);
        const joined = joinerSocket.next('server:joined');
        const memberSeen = ownerSocket.next('member:upserted');
        await call(joiner, 'POST', `/api/invites/${invite.code}/accept`);
        expect(await joined).toMatchObject({ id: server.id, role: 'member' });
        expect(await memberSeen).toMatchObject({ member: { userId: joiner.id, role: 'member' } });

        const channelSeen = joinerSocket.next('channel:upserted');
        await call(owner, 'POST', `/api/servers/${server.id}/channels`, {
            type: 'voice',
            name: 'Studio',
        });
        expect(await channelSeen).toMatchObject({ name: 'Studio', type: 'voice' });

        ownerSocket.socket.close();
        joinerSocket.socket.close();
    });

    it('drops kicked members from the server room', async () => {
        const { owner, member, server } = await serverWithMember();
        const memberSocket = await openSocket(t, member.token);

        const removed = memberSocket.next('server:removed');
        await call(owner, 'DELETE', `/api/servers/${server.id}/members/${member.id}`);
        expect(await removed).toEqual({ serverId: server.id, reason: 'kicked' });

        memberSocket.events.length = 0;
        await call(owner, 'POST', `/api/servers/${server.id}/channels`, {
            type: 'text',
            name: 'secret',
        });
        await new Promise((r) => setTimeout(r, 100));
        expect(memberSocket.events.map(([e]) => e)).not.toContain('channel:upserted');
        memberSocket.socket.close();
    });

    it('broadcasts profile changes to shared servers', async () => {
        const { owner, member } = await serverWithMember();
        const ownerSocket = await openSocket(t, owner.token);
        const seen = ownerSocket.next('member:upserted');
        await call(member, 'PATCH', '/api/me', { name: 'Renamed' });
        expect(await seen).toMatchObject({ member: { userId: member.id, name: 'Renamed' } });
        ownerSocket.socket.close();
    });
});

describe('nicknames', () => {
    it('lets members set their own and higher roles set lower ones', async () => {
        const { owner, member, server } = await serverWithMember();
        const self = await call<Member>(member, 'PATCH', `/api/servers/${server.id}/members/me`, {
            nickname: '  Sprout ',
        });
        expect(self.body).toMatchObject({ userId: member.id, nickname: 'Sprout' });

        const denied = await call(
            member,
            'PATCH',
            `/api/servers/${server.id}/members/${owner.id}`,
            {
                nickname: 'Boss',
            },
        );
        expect(denied.status).toBe(403);

        const byOwner = await call<Member>(
            owner,
            'PATCH',
            `/api/servers/${server.id}/members/${member.id}`,
            {
                nickname: 'Seedling',
            },
        );
        expect(byOwner.body.nickname).toBe('Seedling');

        const cleared = await call<Member>(
            member,
            'PATCH',
            `/api/servers/${server.id}/members/me`,
            {
                nickname: '',
            },
        );
        expect(cleared.body.nickname).toBeNull();

        expect(
            (await call(member, 'PATCH', `/api/servers/${server.id}/members/me`, {})).status,
        ).toBe(400);
    });

    it('broadcasts nickname changes', async () => {
        const { owner, member, server } = await serverWithMember();
        const ownerSocket = await openSocket(t, owner.token);
        const seen = ownerSocket.next('member:upserted');
        await call(member, 'PATCH', `/api/servers/${server.id}/members/me`, { nickname: 'Sprout' });
        expect(await seen).toMatchObject({ serverId: server.id, member: { nickname: 'Sprout' } });
        ownerSocket.socket.close();
    });
});
