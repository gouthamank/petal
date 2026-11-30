import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
    ALL_PERMISSIONS,
    DEFAULT_EVERYONE,
    grant,
    PERM,
    type Channel,
    type ChannelRead,
    type Invite,
    type Member,
    type MessagePage,
    type Override,
    type Ready,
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
    return { status: res.statusCode, body: (res.body ? res.json() : null) as T };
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

const settle = () => new Promise((r) => setTimeout(r, 150));

async function setup(names: string[] = ['Member']) {
    const owner = await createUser(t, 'Owner');
    const { body: server } = await call<ServerSummary>(owner, 'POST', '/api/servers', {
        name: 'Garden',
    });
    const { body: invite } = await call<Invite>(
        owner,
        'POST',
        `/api/servers/${server.id}/invites`,
        {},
    );
    const users: TestUser[] = [];
    for (const name of names) {
        const u = await createUser(t, name);
        await call(u, 'POST', `/api/invites/${invite.code}/accept`);
        users.push(u);
    }
    const detail = await getDetail(owner, server.id);
    return {
        owner,
        users,
        server,
        general: detail.channels.find((c) => c.type === 'text')!,
        lounge: detail.channels.find((c) => c.type === 'voice')!,
        everyone: detail.roles.find((r) => r.everyone)!,
        admin: detail.roles.find((r) => r.name === 'Admin')!,
    };
}

const getDetail = async (as: TestUser, serverId: string) =>
    (await call<ServerDetail>(as, 'GET', `/api/servers/${serverId}`)).body;

const createRole = async (as: TestUser, serverId: string, body: object) =>
    call<Role>(as, 'POST', `/api/servers/${serverId}/roles`, body);

const assign = (as: TestUser, serverId: string, userId: string, roleIds: string[]) =>
    call<Member>(as, 'PATCH', `/api/servers/${serverId}/members/${userId}`, { roleIds });

const setOverrides = (as: TestUser, channelId: string, overrides: Override[]) =>
    call<Override[]>(as, 'PUT', `/api/channels/${channelId}/overrides`, { overrides });

const listRoles = async (as: TestUser, serverId: string) =>
    (await call<Role[]>(as, 'GET', `/api/servers/${serverId}/roles`)).body;

describe('roles', () => {
    it('gives the owner and the Admin role every permission', async () => {
        const { owner, users, server, admin } = await setup();
        const [member] = users as [TestUser];
        expect((await getDetail(owner, server.id)).permissions.server).toBe(ALL_PERMISSIONS);

        const before = await getDetail(member, server.id);
        expect(before.permissions.server).toBe(DEFAULT_EVERYONE);
        expect((await createRole(member, server.id, { name: 'Nope' })).status).toBe(403);

        expect((await assign(owner, server.id, member.id, [admin.id])).body.roleIds).toEqual([
            admin.id,
        ]);
        const after = await getDetail(member, server.id);
        expect(after.permissions.server).toBe(ALL_PERMISSIONS);
        expect(Object.values(after.permissions.channels)).toEqual([
            ALL_PERMISSIONS,
            ALL_PERMISSIONS,
        ]);
        expect((await createRole(member, server.id, { name: 'Yes' })).status).toBe(201);
    });

    it('creates, edits, reorders and deletes roles within the hierarchy', async () => {
        const { owner, users, server, everyone, admin } = await setup();
        const [mod] = users as [TestUser];
        const { body: modRole } = await createRole(owner, server.id, {
            name: 'Mod',
            color: '#ff8800',
            permissions: grant(['manageRoles', 'kickMembers']),
            hoist: true,
        });
        expect(modRole).toMatchObject({ name: 'Mod', position: 1, color: '#ff8800', hoist: true });
        const { body: helper } = await createRole(owner, server.id, { name: 'Helper' });
        await assign(owner, server.id, mod.id, [modRole.id]);
        expect((await listRoles(owner, server.id)).map((r) => [r.name, r.position])).toEqual([
            ['Admin', 3],
            ['Mod', 2],
            ['Helper', 1],
            ['@everyone', 0],
        ]);

        const roleUrl = (id: string) => `/api/servers/${server.id}/roles/${id}`;
        expect((await call(mod, 'PATCH', roleUrl(admin.id), { name: 'Mine' })).status).toBe(403);
        expect((await call(mod, 'PATCH', roleUrl(modRole.id), { name: 'Boss' })).status).toBe(403);
        const renamed = await call<Role>(mod, 'PATCH', roleUrl(helper.id), { name: 'Helpers' });
        expect(renamed.body.name).toBe('Helpers');
        const escalate = await call(mod, 'PATCH', roleUrl(helper.id), {
            permissions: PERM.administrator,
        });
        expect(escalate.status).toBe(403);
        const granted = await call<Role>(mod, 'PATCH', roleUrl(helper.id), {
            permissions: PERM.kickMembers,
        });
        expect(granted.body.permissions).toBe(PERM.kickMembers);
        expect(
            (await createRole(mod, server.id, { name: 'X', permissions: PERM.administrator }))
                .status,
        ).toBe(403);
        const { body: fresh } = await createRole(mod, server.id, { name: 'Fresh' });
        expect(fresh.position).toBe(1);

        const order = `/api/servers/${server.id}/roles/order`;
        const swapped = await call<Role[]>(mod, 'PUT', order, {
            roleIds: [admin.id, modRole.id, fresh.id, helper.id],
        });
        expect(swapped.body.map((r) => r.name)).toEqual([
            'Admin',
            'Mod',
            'Fresh',
            'Helpers',
            '@everyone',
        ]);
        const above = await call(mod, 'PUT', order, {
            roleIds: [modRole.id, admin.id, fresh.id, helper.id],
        });
        expect(above.status).toBe(403);
        expect((await call(mod, 'PUT', order, { roleIds: [admin.id, modRole.id] })).status).toBe(
            400,
        );

        expect((await call(mod, 'DELETE', roleUrl(admin.id))).status).toBe(403);
        expect((await call(mod, 'DELETE', roleUrl(fresh.id))).status).toBe(204);
        expect((await listRoles(owner, server.id)).map((r) => [r.name, r.position])).toEqual([
            ['Admin', 3],
            ['Mod', 2],
            ['Helpers', 1],
            ['@everyone', 0],
        ]);

        expect((await call(owner, 'DELETE', roleUrl(everyone.id))).status).toBe(400);
        const everyoneEdit = await call<Role>(owner, 'PATCH', roleUrl(everyone.id), {
            name: 'all',
            permissions: DEFAULT_EVERYONE & ~PERM.createInvites,
        });
        expect(everyoneEdit.body).toMatchObject({
            name: '@everyone',
            permissions: DEFAULT_EVERYONE & ~PERM.createInvites,
        });
    });

    it('assigns only roles below the actor and never @everyone', async () => {
        const { owner, users, server, everyone, admin } = await setup(['Mod', 'Member']);
        const [mod, member] = users as [TestUser, TestUser];
        const { body: modRole } = await createRole(owner, server.id, {
            name: 'Mod',
            permissions: PERM.manageRoles,
        });
        const { body: helper } = await createRole(owner, server.id, { name: 'Helper' });
        await assign(owner, server.id, mod.id, [modRole.id]);

        const given = await assign(mod, server.id, member.id, [helper.id]);
        expect(given.body.roleIds).toEqual([helper.id]);
        expect((await assign(mod, server.id, member.id, [admin.id])).status).toBe(403);
        expect((await assign(mod, server.id, member.id, [modRole.id])).status).toBe(403);
        expect((await assign(owner, server.id, member.id, [everyone.id])).status).toBe(400);
        expect((await assign(member, server.id, member.id, [])).status).toBe(403);

        const { body: members } = await call<Member[]>(
            owner,
            'GET',
            `/api/servers/${server.id}/members`,
        );
        expect(members.find((m) => m.userId === member.id)?.roleIds).toEqual([helper.id]);
    });

    it('applies the hierarchy to kicks', async () => {
        const { owner, users, server, admin } = await setup(['Mod', 'Boss', 'Member']);
        const [mod, boss, member] = users as [TestUser, TestUser, TestUser];
        const { body: modRole } = await createRole(owner, server.id, {
            name: 'Mod',
            permissions: grant(['kickMembers']),
        });
        await assign(owner, server.id, mod.id, [modRole.id]);
        await assign(owner, server.id, boss.id, [admin.id]);
        const memberUrl = (id: string) => `/api/servers/${server.id}/members/${id}`;

        expect((await call(mod, 'DELETE', memberUrl(boss.id))).status).toBe(403);
        expect((await call(boss, 'DELETE', memberUrl(owner.id))).status).toBe(403);
        expect((await call(member, 'DELETE', memberUrl(mod.id))).status).toBe(403);
        expect((await call(mod, 'DELETE', memberUrl(member.id))).status).toBe(204);
        expect((await call(boss, 'DELETE', memberUrl(mod.id))).status).toBe(204);
    });
});

describe('channel overrides', () => {
    it('hides a channel from members without the allowed role', async () => {
        const { owner, users, server, everyone } = await setup(['Staffer', 'Member']);
        const [staffer, member] = users as [TestUser, TestUser];
        const ownerSock = await open(owner);
        const staffSock = await open(staffer);
        const memberSock = await open(member);

        const { body: secret } = await call<Channel>(
            owner,
            'POST',
            `/api/servers/${server.id}/channels`,
            { type: 'text', name: 'secret' },
        );
        const { body: staff } = await createRole(owner, server.id, { name: 'Staff' });
        await assign(owner, server.id, staffer.id, [staff.id]);
        const saved = await setOverrides(owner, secret.id, [
            { roleId: everyone.id, allow: 0, deny: PERM.viewChannel },
            { roleId: staff.id, allow: PERM.viewChannel, deny: 0 },
        ]);
        expect(saved.status).toBe(200);
        expect(
            (await call<Override[]>(owner, 'GET', `/api/channels/${secret.id}/overrides`)).body,
        ).toHaveLength(2);
        expect((await call(member, 'GET', `/api/channels/${secret.id}/overrides`)).status).toBe(
            404,
        );

        const memberView = await getDetail(member, server.id);
        expect(memberView.channels.map((c) => c.name)).not.toContain('secret');
        expect(memberView.permissions.channels[secret.id]).toBeUndefined();
        const staffView = await getDetail(staffer, server.id);
        expect(staffView.channels.map((c) => c.name)).toContain('secret');
        expect(staffView.permissions.channels[secret.id]).toBe(DEFAULT_EVERYONE);

        const history = `/api/channels/${secret.id}/messages`;
        expect((await call(member, 'GET', history)).status).toBe(404);
        expect((await call<MessagePage>(staffer, 'GET', history)).status).toBe(200);
        const reads = (
            await call<ChannelRead[]>(member, 'GET', `/api/servers/${server.id}/reads`)
        ).body.map((r) => r.channelId);
        expect(reads).not.toContain(secret.id);

        const typing = await memberSock.socket.emitWithAck('typing', { channelId: secret.id });
        expect(typing.ok ? null : typing.error.code).toBe('NOT_FOUND');
        const sneak = await memberSock.socket.emitWithAck('message:send', {
            channelId: secret.id,
            content: 'let me in',
        } as never);
        expect(sneak.ok ? null : sneak.error.code).toBe('NOT_FOUND');

        memberSock.events.length = 0;
        const staffGot = staffSock.next('message:created');
        ok(
            await ownerSock.socket.emitWithAck('message:send', {
                channelId: secret.id,
                content: 'staff only',
            } as never),
        );
        expect(await staffGot).toMatchObject({ channelId: secret.id, content: 'staff only' });
        await settle();
        expect(memberSock.events.map(([e]) => e)).not.toContain('message:created');

        await assign(owner, server.id, member.id, [staff.id]);
        const memberGot = memberSock.next('message:created');
        ok(
            await ownerSock.socket.emitWithAck('message:send', {
                channelId: secret.id,
                content: 'welcome',
            } as never),
        );
        expect(await memberGot).toMatchObject({ content: 'welcome' });
    });

    it('refuses sends in a read-only channel but still shows history', async () => {
        const { owner, users, general, everyone } = await setup();
        const [member] = users as [TestUser];
        await setOverrides(owner, general.id, [
            { roleId: everyone.id, allow: 0, deny: PERM.sendMessages },
        ]);
        const memberSock = await open(member);
        const ownerSock = await open(owner);
        const denied = await memberSock.socket.emitWithAck('message:send', {
            channelId: general.id,
            content: 'hi',
        } as never);
        expect(denied.ok ? null : denied.error.code).toBe('FORBIDDEN');
        ok(
            await ownerSock.socket.emitWithAck('message:send', {
                channelId: general.id,
                content: 'announcement',
            } as never),
        );
        const { body } = await call<MessagePage>(
            member,
            'GET',
            `/api/channels/${general.id}/messages`,
        );
        expect(body.messages.map((m) => m.content)).toEqual(['announcement']);
    });

    it('validates overrides and requires manageChannels', async () => {
        const { owner, users, general, everyone } = await setup();
        const [member] = users as [TestUser];
        const entry = { roleId: everyone.id, allow: 0, deny: 1 };
        expect((await setOverrides(member, general.id, [entry])).status).toBe(403);
        expect((await setOverrides(owner, general.id, [entry, entry])).status).toBe(400);
        expect(
            (
                await setOverrides(owner, general.id, [
                    { ...entry, allow: PERM.sendMessages, deny: PERM.sendMessages },
                ])
            ).status,
        ).toBe(400);
        const masked = await setOverrides(owner, general.id, [
            { ...entry, allow: PERM.administrator, deny: PERM.sendMessages },
        ]);
        expect(masked.body).toEqual([{ ...entry, allow: 0, deny: PERM.sendMessages }]);
    });
});

describe('voice permissions', () => {
    it('refuses audio without speak and joins without connect', async () => {
        const { owner, users, lounge, everyone } = await setup();
        const [member] = users as [TestUser];
        await setOverrides(owner, lounge.id, [{ roleId: everyone.id, allow: 0, deny: PERM.speak }]);
        const a = new Client(await open(member));
        await a.join(lounge.id);
        await a.transport('send');
        await expect(a.produce('audio', 'mic')).rejects.toThrow(/permission to speak/);
        const cam = await a.produce('video', 'camera');
        expect(cam.id).toBeTruthy();

        const ended = a.s.next('voice:ended');
        await setOverrides(owner, lounge.id, [
            { roleId: everyone.id, allow: 0, deny: PERM.connect },
        ]);
        expect(await ended).toEqual({ reason: 'removed' });
        const refused = await a.s.socket.emitWithAck('voice:join', { channelId: lounge.id });
        expect(refused.ok ? null : refused.error.code).toBe('FORBIDDEN');

        const o = new Client(await open(owner));
        await o.join(lounge.id);
        await o.transport('send');
        expect((await o.produce('audio', 'mic')).id).toBeTruthy();
    });

    it('keeps hidden voice channels out of the connect snapshot', async () => {
        const { owner, users, lounge, everyone } = await setup();
        const [member] = users as [TestUser];
        const o = new Client(await open(owner));
        await o.join(lounge.id);
        await setOverrides(owner, lounge.id, [
            { roleId: everyone.id, allow: 0, deny: PERM.viewChannel },
        ]);
        const { io } = await import('socket.io-client');
        const late = io(t.url, {
            transports: ['websocket'],
            auth: { token: member.token },
            reconnection: false,
        });
        const seen: string[] = [];
        late.onAny((event: string) => seen.push(event));
        const ready = await new Promise<Ready>((resolve) => late.once('ready', resolve));
        await settle();
        expect(ready.voice.map((v) => v.channelId)).not.toContain(lounge.id);
        expect(ready.servers.flatMap((d) => d.channels.map((c) => c.id))).not.toContain(lounge.id);
        expect(seen).not.toContain('voice:participants');
        const join = await late.emitWithAck('voice:join', { channelId: lounge.id });
        expect(join.ok ? null : join.error.code).toBe('NOT_FOUND');
        late.close();
    });
});

describe('refresh', () => {
    it('emits server:refresh to members when roles change', async () => {
        const { owner, users, server } = await setup();
        const [member] = users as [TestUser];
        const s = await open(member);
        const created = s.next('server:refresh');
        const { body: role } = await createRole(owner, server.id, { name: 'Gardener' });
        expect(await created).toEqual({ serverId: server.id });

        const updated = s.next('server:refresh');
        await call(owner, 'PATCH', `/api/servers/${server.id}/roles/${role.id}`, {
            color: '#00aa00',
        });
        expect(await updated).toEqual({ serverId: server.id });

        const assigned = s.next('server:refresh');
        await assign(owner, server.id, member.id, [role.id]);
        expect(await assigned).toEqual({ serverId: server.id });
    });
});
