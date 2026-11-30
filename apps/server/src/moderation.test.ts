import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
    grant,
    PERM,
    type Channel,
    type Invite,
    type Participant,
    type Role,
    type ServerDetail,
    type ServerSummary,
} from '@petal/protocol';
import {
    createTestApp,
    createUser,
    openSocket,
    type TestApp,
    type TestUser,
} from '#server-test/helpers';
import { Client, ok, type Sock } from '#server-test/voice';

let t: TestApp;

beforeAll(async () => {
    t = await createTestApp();
});
afterAll(() => t.close());
beforeEach(() => t.reset());

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

async function call<T = unknown>(as: TestUser, method: Method, url: string, payload?: object) {
    const res = await t.app.http.inject({ method, url, headers: as.headers, payload });
    return (res.body ? res.json() : null) as T;
}

let sockets: Sock[] = [];
const open = async (u: TestUser) => {
    const s = await openSocket(t, u.token);
    sockets.push(s);
    return s;
};
afterEach(async () => {
    sockets.forEach((s) => s.socket.close());
    sockets = [];
    await new Promise((r) => setTimeout(r, 50));
});

async function setup() {
    const owner = await createUser(t, 'Owner');
    const server = await call<ServerSummary>(owner, 'POST', '/api/servers', { name: 'Garden' });
    const invite = await call<Invite>(owner, 'POST', `/api/servers/${server.id}/invites`, {});
    const join = async (name: string) => {
        const u = await createUser(t, name);
        await call(u, 'POST', `/api/invites/${invite.code}/accept`);
        return u;
    };
    const [boss, mod, member] = [await join('Boss'), await join('Mod'), await join('Member')];
    const detail = await call<ServerDetail>(owner, 'GET', `/api/servers/${server.id}`);
    const admin = detail.roles.find((r) => r.name === 'Admin')!;
    const everyone = detail.roles.find((r) => r.everyone)!;
    const modRole = await call<Role>(owner, 'POST', `/api/servers/${server.id}/roles`, {
        name: 'Mod',
        permissions: grant(['muteMembers', 'deafenMembers', 'moveMembers']),
    });
    const assign = (u: TestUser, roleId: string) =>
        call(owner, 'PATCH', `/api/servers/${server.id}/members/${u.id}`, { roleIds: [roleId] });
    await assign(boss, admin.id);
    await assign(mod, modRole.id);
    return {
        owner,
        boss,
        mod,
        member,
        server,
        everyone,
        modRole,
        lounge: detail.channels.find((c) => c.type === 'voice')!,
    };
}

const moderate = (s: Sock, channelId: string, userId: string, action: string) =>
    s.socket.emitWithAck('voice:moderate', { channelId, userId, action } as never);

const code = (res: { ok: boolean; error?: { code: string } }) => (res.ok ? null : res.error?.code);

const participant = (update: unknown, userId: string) =>
    (update as { participants: Participant[] }).participants.find((p) => p.userId === userId);

const roomOf = (c: Client, userId: string) => t.app.voice.current(userId, c.s.socket.id!);

describe('server mute', () => {
    it('closes the mic, refuses new audio, persists across rejoin and lifts on unmute', async () => {
        const { mod, member, lounge } = await setup();
        const m = new Client(await open(mod));
        const a = new Client(await open(member));
        await a.join(lounge.id);
        await a.transport('send');
        const mic = await a.produce('audio', 'mic');

        const closed = a.s.next('voice:producer:closed');
        const update = a.s.next('voice:participants');
        ok(await moderate(m.s, lounge.id, member.id, 'mute'));
        expect(await closed).toEqual({ producerId: mic.id });
        expect(participant(await update, member.id)).toMatchObject({
            serverMuted: true,
            muted: true,
        });
        await expect(a.produce('audio', 'mic')).rejects.toThrow(/muted by a moderator/);
        expect(code(await moderate(a.s, lounge.id, member.id, 'unmute'))).toBe('FORBIDDEN');

        ok(await a.s.socket.emitWithAck('voice:leave', {}));
        const rejoined = await a.join(lounge.id);
        expect(rejoined.participants.find((p) => p.userId === member.id)).toMatchObject({
            serverMuted: true,
        });
        await a.transport('send');
        await expect(a.produce('audio', 'mic')).rejects.toThrow(/muted by a moderator/);
        expect((await a.produce('video', 'camera')).id).toBeTruthy();

        ok(await moderate(m.s, lounge.id, member.id, 'unmute'));
        expect((await a.produce('audio', 'mic')).id).toBeTruthy();
    });

    it('can be set for someone who is not in a call', async () => {
        const { mod, member, lounge } = await setup();
        const m = await open(mod);
        ok(await moderate(m, lounge.id, member.id, 'mute'));
        const a = new Client(await open(member));
        const ack = await a.join(lounge.id);
        expect(ack.participants[0]).toMatchObject({ userId: member.id, serverMuted: true });
    });
});

describe('server deafen', () => {
    it('pauses audio consumers, refuses resume and restores audio on undeafen', async () => {
        const { owner, mod, member, lounge } = await setup();
        const o = new Client(await open(owner));
        const a = new Client(await open(member));
        const m = await open(mod);
        await o.join(lounge.id);
        await o.transport('send');
        const mic = await o.produce('audio', 'mic');
        await a.join(lounge.id);
        await a.transport('recv');
        await a.transport('send');
        const consumer = await a.consume(mic.id);

        const peer = async () => (await roomOf(a, member.id)).peers.get(member.id)!;
        const serverConsumer = async () => (await peer()).consumers.get(consumer.id)!;
        expect((await serverConsumer()).paused).toBe(false);

        const update = a.s.next('voice:participants');
        ok(await moderate(m, lounge.id, member.id, 'deafen'));
        expect(participant(await update, member.id)).toMatchObject({
            serverDeafened: true,
            muted: true,
        });
        expect((await serverConsumer()).paused).toBe(true);
        const resume = await a.s.socket.emitWithAck('voice:consumer:resume', {
            consumerId: consumer.id,
        });
        expect(code(resume)).toBe('FORBIDDEN');
        await expect(a.produce('audio', 'mic')).rejects.toThrow(/deafened by a moderator/);
        expect(code(await moderate(a.s, lounge.id, member.id, 'undeafen'))).toBe('FORBIDDEN');

        ok(await moderate(m, lounge.id, member.id, 'undeafen'));
        expect((await serverConsumer()).paused).toBe(false);
        expect((await peer()).serverDeafened).toBe(false);
    });
});

describe('moderation hierarchy', () => {
    it('only lets people act on members strictly below them', async () => {
        const { owner, boss, mod, member, lounge } = await setup();
        const [o, b, m, a] = (await Promise.all([owner, boss, mod, member].map(open))) as [
            Sock,
            Sock,
            Sock,
            Sock,
        ];
        expect(code(await moderate(m, lounge.id, boss.id, 'mute'))).toBe('FORBIDDEN');
        expect(code(await moderate(b, lounge.id, owner.id, 'mute'))).toBe('FORBIDDEN');
        expect(code(await moderate(a, lounge.id, mod.id, 'mute'))).toBe('FORBIDDEN');
        expect(code(await moderate(a, lounge.id, member.id, 'deafen'))).toBe('FORBIDDEN');
        expect(code(await moderate(m, lounge.id, mod.id, 'mute'))).toBe('FORBIDDEN');
        ok(await moderate(m, lounge.id, member.id, 'mute'));
        ok(await moderate(b, lounge.id, mod.id, 'deafen'));
        ok(await moderate(o, lounge.id, boss.id, 'mute'));
    });
});

describe('move and disconnect', () => {
    it('moves someone into a channel they cannot join themselves', async () => {
        const { owner, mod, member, server, everyone, modRole, lounge } = await setup();
        const late = await call<Channel>(owner, 'POST', `/api/servers/${server.id}/channels`, {
            type: 'voice',
            name: 'Late Night',
        });
        await call(owner, 'PUT', `/api/channels/${late.id}/overrides`, {
            overrides: [
                { roleId: everyone.id, allow: 0, deny: PERM.connect },
                { roleId: modRole.id, allow: PERM.connect, deny: 0 },
            ],
        });
        const m = await open(mod);
        const a = new Client(await open(member));
        await a.join(lounge.id);

        const moved = a.s.next('voice:moved');
        ok(await m.socket.emitWithAck('voice:move', { userId: member.id, channelId: late.id }));
        expect(await moved).toEqual({ channelId: late.id, serverId: server.id });
        expect(await t.app.voice.snapshot([lounge.id])).toEqual([]);
        expect(
            code(await a.s.socket.emitWithAck('voice:transport:create', { direction: 'send' })),
        ).toBe('BAD_REQUEST');

        const ack = await a.join(late.id);
        expect(ack.participants.map((p) => p.userId)).toEqual([member.id]);
        ok(await a.s.socket.emitWithAck('voice:leave', {}));
        const refused = await a.s.socket.emitWithAck('voice:join', { channelId: late.id });
        expect(code(refused)).toBe('FORBIDDEN');
    });

    it('refuses movers without moveMembers or connect on the target', async () => {
        const { owner, mod, member, server, everyone, lounge } = await setup();
        const late = await call<Channel>(owner, 'POST', `/api/servers/${server.id}/channels`, {
            type: 'voice',
            name: 'Late Night',
        });
        await call(owner, 'PUT', `/api/channels/${late.id}/overrides`, {
            overrides: [{ roleId: everyone.id, allow: 0, deny: PERM.connect }],
        });
        const a = new Client(await open(member));
        const m = await open(mod);
        await a.join(lounge.id);
        const refused = await m.socket.emitWithAck('voice:move', {
            userId: member.id,
            channelId: late.id,
        });
        expect(code(refused)).toBe('FORBIDDEN');

        const plain = new Client(await open(mod));
        await plain.join(lounge.id);
        const byMember = await a.s.socket.emitWithAck('voice:move', {
            userId: mod.id,
            channelId: lounge.id,
        });
        expect(code(byMember)).toBe('FORBIDDEN');
    });

    it('disconnects someone from the call', async () => {
        const { mod, member, lounge } = await setup();
        const a = new Client(await open(member));
        const m = await open(mod);
        await a.join(lounge.id);
        const byMember = await a.s.socket.emitWithAck('voice:disconnect', {
            channelId: lounge.id,
            userId: mod.id,
        });
        expect(code(byMember)).toBe('FORBIDDEN');

        const ended = a.s.next('voice:ended');
        ok(
            await m.socket.emitWithAck('voice:disconnect', {
                channelId: lounge.id,
                userId: member.id,
            }),
        );
        expect(await ended).toEqual({ reason: 'disconnected' });
        expect(t.app.voice.activeRooms()).toBe(0);
        const again = await m.socket.emitWithAck('voice:disconnect', {
            channelId: lounge.id,
            userId: member.id,
        });
        expect(code(again)).toBe('BAD_REQUEST');
    });
});
