import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import {
    PERM,
    type Invite,
    type Override,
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
import { ok, type Sock } from '#server-test/voice';

let t: TestApp;
let sockets: Sock[] = [];

beforeAll(async () => {
    t = await createTestApp();
});
afterAll(() => t.close());
beforeEach(() => t.reset());
afterEach(async () => {
    sockets.forEach((s) => s.socket.close());
    sockets = [];
    await new Promise((r) => setTimeout(r, 50));
});

type Method = 'GET' | 'POST' | 'PUT';

async function call<T>(as: TestUser, method: Method, url: string, payload?: object) {
    const res = await t.app.http.inject({ method, url, headers: as.headers, payload });
    return res.json<T>();
}

async function open(u: TestUser) {
    const s = await openSocket(t, u.token);
    sockets.push(s);
    return s;
}

async function serverWith(owner: TestUser, member: TestUser, name: string) {
    const server = await call<ServerSummary>(owner, 'POST', '/api/servers', { name });
    const invite = await call<Invite>(owner, 'POST', `/api/servers/${server.id}/invites`, {});
    await call(member, 'POST', `/api/invites/${invite.code}/accept`);
    return call<ServerDetail>(owner, 'GET', `/api/servers/${server.id}`);
}

it('sends every server with only the channels the member can see', async () => {
    const owner = await createUser(t, 'Owner');
    const member = await createUser(t, 'Member');
    const garden = await serverWith(owner, member, 'Garden');
    const shed = await serverWith(owner, member, 'Shed');
    const everyone = garden.roles.find((r) => r.everyone)!;
    const general = garden.channels.find((c) => c.type === 'text')!;
    const lounge = garden.channels.find((c) => c.type === 'voice')!;
    await call<Override[]>(owner, 'PUT', `/api/channels/${lounge.id}/overrides`, {
        overrides: [{ roleId: everyone.id, allow: 0, deny: PERM.viewChannel }],
    });

    const o = await open(owner);
    ok(await o.socket.emitWithAck('message:send', { channelId: general.id, content: 'hi' }));
    const { ready } = await open(member);

    expect(ready.servers.map((d) => d.server.name)).toEqual(['Garden', 'Shed']);
    const mine = ready.servers.find((d) => d.server.id === garden.server.id)!;
    expect(mine.channels.map((c) => c.id)).toEqual([general.id]);
    expect(mine.permissions.channels[lounge.id]).toBeUndefined();
    expect(ready.servers.find((d) => d.server.id === shed.server.id)!.channels).toHaveLength(2);

    const read = ready.reads.find((r) => r.channelId === general.id)!;
    expect(read.lastMessageId).not.toBeNull();
    expect(read.lastReadId).toBeNull();
    expect(ready.reads.map((r) => r.channelId)).toContain(
        shed.channels.find((c) => c.type === 'text')!.id,
    );
    expect(ready.presence.map((p) => p.userId)).toContain(owner.id);
});

it('builds the snapshot with the same number of queries however many servers there are', async () => {
    const owner = await createUser(t, 'Owner');
    const member = await createUser(t, 'Member');
    await serverWith(owner, member, 'One');

    const count = async () => {
        const select = vi.spyOn(t.app.db, 'select');
        const execute = vi.spyOn(t.app.db, 'execute');
        const { ready } = await open(member);
        const total = select.mock.calls.length + execute.mock.calls.length;
        select.mockRestore();
        execute.mockRestore();
        return { total, servers: ready.servers.length };
    };

    // The first connect also loads the member's chosen status into the presence cache.
    await count();
    const one = await count();
    for (const name of ['Two', 'Three', 'Four']) await serverWith(owner, member, name);
    const four = await count();

    expect(one.servers).toBe(1);
    expect(four.servers).toBe(4);
    expect(four.total).toBe(one.total);
});
