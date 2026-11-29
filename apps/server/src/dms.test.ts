import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type {
    Dm,
    Invite,
    Message,
    MessagePage,
    Presence,
    ServerSummary,
    UserSummary,
} from '@petal/protocol';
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

type Sock = Awaited<ReturnType<typeof openSocket>>;
const sockets: Sock[] = [];
afterEach(() => {
    for (const s of sockets.splice(0)) s.socket.disconnect();
});

const ok = <T>(res: { ok: boolean; data?: T; error?: unknown }) => {
    if (!res.ok) throw new Error(`expected ok, got ${JSON.stringify(res)}`);
    return res.data as T;
};

const open = async (u: TestUser) => {
    const s = await openSocket(t, u.token);
    sockets.push(s);
    return s;
};

const until = async (check: () => boolean) => {
    for (let i = 0; i < 100 && !check(); i++) await new Promise((r) => setTimeout(r, 10));
    expect(check()).toBe(true);
};

const req = (
    u: TestUser,
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    url: string,
    payload?: object,
) => t.app.http.inject({ method, url, headers: u.headers, payload });

async function setup() {
    const ada = await createUser(t, 'Ada');
    const bo = await createUser(t, 'Bo');
    const cy = await createUser(t, 'Cy');
    const stranger = await createUser(t, 'Stranger');
    const server = (
        await req(ada, 'POST', '/api/servers', { name: 'Garden' })
    ).json<ServerSummary>();
    const invite = (await req(ada, 'POST', `/api/servers/${server.id}/invites`, {})).json<Invite>();
    await req(bo, 'POST', `/api/invites/${invite.code}/accept`);
    await req(cy, 'POST', `/api/invites/${invite.code}/accept`);
    return { ada, bo, cy, stranger, server };
}

describe('direct messages', () => {
    it('lists contacts who share a server and refuses strangers', async () => {
        const { ada, bo, cy, stranger } = await setup();
        const contacts = (await req(ada, 'GET', '/api/contacts')).json<UserSummary[]>();
        expect(contacts.map((c) => c.userId).sort()).toEqual([bo.id, cy.id].sort());
        const res = await req(ada, 'POST', '/api/dms', { userIds: [stranger.id] });
        expect(res.statusCode).toBe(403);
    });

    it('reuses a 1:1 conversation and reveals it to the recipient on first message', async () => {
        const { ada, bo, stranger } = await setup();
        const first = await req(ada, 'POST', '/api/dms', { userIds: [bo.id] });
        expect(first.statusCode).toBe(201);
        const dm = first.json<Dm>();
        expect(dm.kind).toBe('dm');
        const again = await req(ada, 'POST', '/api/dms', { userIds: [bo.id, ada.id] });
        expect(again.statusCode).toBe(200);
        expect(again.json<Dm>().id).toBe(dm.id);
        expect((await req(bo, 'GET', '/api/dms')).json<Dm[]>()).toEqual([]);

        const a = await open(ada);
        const b = await open(bo);
        const message = ok<Message>(
            await a.socket.emitWithAck('message:send', {
                channelId: dm.id,
                content: `hi <@${bo.id}> and <@${stranger.id}>`,
                attachmentIds: [],
            }),
        );
        expect(message.mentions).toEqual([bo.id]);
        await until(() => b.events.some(([e]) => e === 'message:created'));
        const upserted = b.events.find(([e]) => e === 'dm:upserted')?.[1] as Dm;
        expect(upserted.id).toBe(dm.id);
        expect(upserted.lastMessageId).toBe(message.id);
        expect(upserted.preview?.content).toContain('hi');

        const listed = (await req(bo, 'GET', '/api/dms')).json<Dm[]>();
        expect(listed.map((d) => d.id)).toEqual([dm.id]);
        expect(listed[0]!.lastReadId).toBeNull();
        expect(
            (await req(bo, 'GET', `/api/channels/${dm.id}/messages`)).json<MessagePage>().messages,
        ).toHaveLength(1);
        expect((await req(stranger, 'GET', `/api/channels/${dm.id}/messages`)).statusCode).toBe(
            404,
        );
    });

    it('relays typing and reactions only to participants', async () => {
        const { ada, bo, cy } = await setup();
        const dm = (await req(ada, 'POST', '/api/dms', { userIds: [bo.id] })).json<Dm>();
        const a = await open(ada);
        const b = await open(bo);
        const c = await open(cy);
        ok(await a.socket.emitWithAck('typing', { channelId: dm.id }));
        await until(() => b.events.some(([e]) => e === 'typing'));
        expect(c.events.some(([e]) => e === 'typing')).toBe(false);
        expect((await c.socket.emitWithAck('typing', { channelId: dm.id })).ok).toBe(false);
    });

    it('closes a 1:1 for one side only', async () => {
        const { ada, bo } = await setup();
        const dm = (await req(ada, 'POST', '/api/dms', { userIds: [bo.id] })).json<Dm>();
        expect((await req(ada, 'DELETE', `/api/dms/${dm.id}`)).statusCode).toBe(204);
        expect((await req(ada, 'GET', '/api/dms')).json<Dm[]>()).toEqual([]);
        expect((await req(ada, 'GET', `/api/channels/${dm.id}/messages`)).statusCode).toBe(200);
    });

    it('creates, renames and leaves group conversations', async () => {
        const { ada, bo, cy } = await setup();
        const b = await open(bo);
        const created = await req(ada, 'POST', '/api/dms', {
            userIds: [bo.id, cy.id],
            name: 'plot',
        });
        expect(created.statusCode).toBe(201);
        const group = created.json<Dm>();
        expect(group.kind).toBe('group');
        expect(group.name).toBe('plot');
        expect(group.participants).toHaveLength(3);
        await until(() => b.events.some(([e]) => e === 'dm:upserted'));

        const renamed = (
            await req(bo, 'PATCH', `/api/dms/${group.id}`, { name: 'beds' })
        ).json<Dm>();
        expect(renamed.name).toBe('beds');

        b.events.length = 0;
        await req(cy, 'DELETE', `/api/dms/${group.id}`);
        await until(() => b.events.some(([e]) => e === 'dm:upserted'));
        const after = b.events.find(([e]) => e === 'dm:upserted')![1] as Dm;
        expect(after.participants.map((p) => p.userId)).not.toContain(cy.id);
        expect((await req(cy, 'GET', `/api/channels/${group.id}/messages`)).statusCode).toBe(404);

        await req(ada, 'DELETE', `/api/dms/${group.id}`);
        await req(bo, 'DELETE', `/api/dms/${group.id}`);
        expect((await req(bo, 'GET', `/api/channels/${group.id}/messages`)).statusCode).toBe(404);
    });

    it('caps group size', async () => {
        const { ada } = await setup();
        const ids = Array.from({ length: 10 }, (_, i) => `u${i}`);
        expect((await req(ada, 'POST', '/api/dms', { userIds: ids })).statusCode).toBe(400);
    });
});

describe('presence', () => {
    const presences = (s: Sock, userId: string) =>
        s.events
            .filter(([e, p]) => e === 'presence' && (p as Presence).userId === userId)
            .map(([, p]) => p as Presence);

    it('shares status with co-members and hides invisible users', async () => {
        const { ada, bo, stranger } = await setup();
        const a = await open(ada);
        const s = await open(stranger);
        const b = await openSocket(t, bo.token);
        sockets.push(b);
        const snapshot = await new Promise<{ entries: Presence[] }>((resolve) => {
            const late = b.events.find(([e]) => e === 'presence:snapshot');
            if (late) resolve(late[1] as { entries: Presence[] });
            else b.socket.once('presence:snapshot', resolve);
        });
        expect(snapshot.entries.find((p) => p.userId === ada.id)?.status).toBe('online');
        await until(() => presences(a, bo.id).at(-1)?.status === 'online');

        ok(await b.socket.emitWithAck('presence:set', { status: 'dnd', text: 'focusing' }));
        await until(() => presences(a, bo.id).at(-1)?.status === 'dnd');
        expect(presences(a, bo.id).at(-1)?.text).toBe('focusing');

        ok(await b.socket.emitWithAck('presence:set', { status: 'online' }));
        ok(await b.socket.emitWithAck('presence:idle', { idle: true }));
        await until(() => presences(a, bo.id).at(-1)?.status === 'idle');

        ok(await b.socket.emitWithAck('presence:set', { status: 'invisible' }));
        await until(() => presences(a, bo.id).at(-1)?.status === 'offline');
        const me = (await req(bo, 'GET', '/api/me')).json<{ status: string; statusText: string }>();
        expect(me).toMatchObject({ status: 'invisible', statusText: 'focusing' });

        ok(await b.socket.emitWithAck('presence:set', { status: 'online', text: null }));
        ok(await b.socket.emitWithAck('presence:idle', { idle: false }));
        await until(() => presences(a, bo.id).at(-1)?.status === 'online');
        b.socket.disconnect();
        await until(() => presences(a, bo.id).at(-1)?.status === 'offline');
        expect(presences(s, bo.id)).toEqual([]);
    });
});

describe('dm calls', () => {
    it('rings the other participants and relays declines', async () => {
        const { ada, bo, cy } = await setup();
        const dm = (await req(ada, 'POST', '/api/dms', { userIds: [bo.id] })).json<Dm>();
        const a = await open(ada);
        const b = await open(bo);
        const c = await open(cy);
        ok(await a.socket.emitWithAck('voice:join', { channelId: dm.id }));
        await until(() => b.events.some(([e]) => e === 'call:ring'));
        expect(b.events.find(([e]) => e === 'call:ring')![1]).toEqual({
            channelId: dm.id,
            userId: ada.id,
            name: 'Ada',
        });
        await until(() => b.events.some(([e]) => e === 'voice:participants'));
        expect((b.events.find(([e]) => e === 'dm:upserted')?.[1] as Dm).id).toBe(dm.id);
        expect(c.events.some(([e]) => e === 'call:ring' || e === 'voice:participants')).toBe(false);
        expect((await c.socket.emitWithAck('voice:join', { channelId: dm.id })).ok).toBe(false);

        ok(await b.socket.emitWithAck('call:decline', { channelId: dm.id }));
        await until(() => a.events.some(([e]) => e === 'call:declined'));

        a.events.length = 0;
        ok(await b.socket.emitWithAck('voice:join', { channelId: dm.id }));
        await new Promise((r) => setTimeout(r, 50));
        expect(a.events.some(([e]) => e === 'call:ring')).toBe(false);
    });
});
