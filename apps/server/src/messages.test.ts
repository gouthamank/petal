import { sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type {
    Attachment,
    Channel,
    ChannelRead,
    Invite,
    Message,
    MessagePage,
    ServerDetail,
    ServerSummary,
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

async function setup() {
    const owner = await createUser(t, 'Owner');
    const member = await createUser(t, 'Member');
    const stranger = await createUser(t, 'Stranger');
    const h = (u: TestUser) => u.headers;
    const server = (
        await t.app.http.inject({
            method: 'POST',
            url: '/api/servers',
            headers: h(owner),
            payload: { name: 'Garden' },
        })
    ).json<ServerSummary>();
    const detail = (
        await t.app.http.inject({
            method: 'GET',
            url: `/api/servers/${server.id}`,
            headers: h(owner),
        })
    ).json<ServerDetail>();
    const general = detail.channels.find((c) => c.type === 'text')!;
    const lounge = detail.channels.find((c) => c.type === 'voice')!;
    const invite = (
        await t.app.http.inject({
            method: 'POST',
            url: `/api/servers/${server.id}/invites`,
            headers: h(owner),
            payload: {},
        })
    ).json<Invite>();
    await t.app.http.inject({
        method: 'POST',
        url: `/api/invites/${invite.code}/accept`,
        headers: h(member),
    });
    const sockets: Sock[] = [];
    const open = async (u: TestUser) => {
        const s = await openSocket(t, u.token);
        sockets.push(s);
        return s;
    };
    return { owner, member, stranger, server, general, lounge, open, sockets };
}

async function send(s: Sock, input: Parameters<Sock['socket']['emitWithAck']>[1] & object) {
    return s.socket.emitWithAck('message:send', input as never);
}

const ok = <T>(res: { ok: boolean; data?: T; error?: { code: string } }) => {
    if (!res.ok) throw new Error(`expected ok, got ${JSON.stringify(res)}`);
    return res.data as T;
};

describe('messages', () => {
    let ctx: Awaited<ReturnType<typeof setup>>;
    beforeEach(async () => {
        ctx = await setup();
    });
    afterEach(() => ctx.sockets.forEach((s) => s.socket.close()));

    it('sends to the channel and broadcasts to other members', async () => {
        const a = await ctx.open(ctx.owner);
        const b = await ctx.open(ctx.member);
        const seen = b.next('message:created');
        const message = ok<Message>(
            await send(a, { channelId: ctx.general.id, content: '  hello **garden**  ' }),
        );
        expect(message).toMatchObject({
            content: 'hello **garden**',
            authorId: ctx.owner.id,
            authorName: 'Owner',
        });
        expect(await seen).toMatchObject({ id: message.id });
        await new Promise((r) => setTimeout(r, 50));
        expect(a.events.map(([e]) => e)).not.toContain('message:created');
    });

    it('stores a resent message once when the nonce repeats', async () => {
        const a = await ctx.open(ctx.owner);
        const b = await ctx.open(ctx.member);
        const input = { channelId: ctx.general.id, content: 'once', nonce: 'nonce-1234' };
        const [first, second] = await Promise.all([send(a, input), send(a, input)]);
        const third = await send(a, input);
        const ids = [first, second, third].map((r) => ok<Message>(r).id);
        expect(new Set(ids).size).toBe(1);
        await new Promise((r) => setTimeout(r, 100));
        expect(b.events.filter(([e]) => e === 'message:created')).toHaveLength(1);
        const page = (
            await t.app.http.inject({
                method: 'GET',
                url: `/api/channels/${ctx.general.id}/messages`,
                headers: ctx.owner.headers,
            })
        ).json<{ messages: Message[] }>();
        expect(page.messages.filter((m) => m.content === 'once')).toHaveLength(1);

        const elsewhere = await send(b, { ...input, content: 'mine' });
        expect(ok<Message>(elsewhere).authorId).toBe(ctx.member.id);
    });

    it('rejects empty messages, voice channels and non-members', async () => {
        const a = await ctx.open(ctx.owner);
        const s = await ctx.open(ctx.stranger);
        expect((await send(a, { channelId: ctx.general.id, content: '   ' })).ok).toBe(false);
        const voice = await send(a, { channelId: ctx.lounge.id, content: 'hi' });
        expect(voice.ok ? null : voice.error.code).toBe('BAD_REQUEST');
        const stranger = await send(s, { channelId: ctx.general.id, content: 'hi' });
        expect(stranger.ok ? null : stranger.error.code).toBe('NOT_FOUND');
    });

    it('paginates history newest-first with a cursor and returns pages in order', async () => {
        const a = await ctx.open(ctx.owner);
        for (let i = 0; i < 7; i++)
            ok(await send(a, { channelId: ctx.general.id, content: `m${i}` }));
        const get = async (q: string) =>
            (
                await t.app.http.inject({
                    method: 'GET',
                    url: `/api/channels/${ctx.general.id}/messages${q}`,
                    headers: ctx.owner.headers,
                })
            ).json<MessagePage>();
        const first = await get('?limit=3');
        expect(first.messages.map((m) => m.content)).toEqual(['m4', 'm5', 'm6']);
        expect(first.hasMore).toBe(true);
        const second = await get(`?limit=3&before=${first.messages[0]!.id}`);
        expect(second.messages.map((m) => m.content)).toEqual(['m1', 'm2', 'm3']);
        const last = await get(`?limit=3&before=${second.messages[0]!.id}`);
        expect(last).toMatchObject({ hasMore: false, messages: [{ content: 'm0' }] });

        const stranger = await t.app.http.inject({
            method: 'GET',
            url: `/api/channels/${ctx.general.id}/messages`,
            headers: ctx.stranger.headers,
        });
        expect(stranger.statusCode).toBe(404);
    });

    it('lets authors edit, and authors or admins delete', async () => {
        const a = await ctx.open(ctx.owner);
        const b = await ctx.open(ctx.member);
        const mine = ok<Message>(await send(b, { channelId: ctx.general.id, content: 'tpyo' }));
        const notYours = await a.socket.emitWithAck('message:edit', {
            messageId: mine.id,
            content: 'hijack',
        });
        expect(notYours.ok ? null : notYours.error.code).toBe('FORBIDDEN');

        const updated = a.next('message:updated');
        const edited = ok<Message>(
            await b.socket.emitWithAck('message:edit', { messageId: mine.id, content: 'typo' }),
        );
        expect(edited.editedAt).not.toBeNull();
        expect(await updated).toMatchObject({ content: 'typo' });

        const ownerMsg = ok<Message>(
            await send(a, { channelId: ctx.general.id, content: 'owner says' }),
        );
        const denied = await b.socket.emitWithAck('message:delete', { messageId: ownerMsg.id });
        expect(denied.ok ? null : denied.error.code).toBe('FORBIDDEN');

        const deleted = b.next('message:deleted');
        ok(await a.socket.emitWithAck('message:delete', { messageId: mine.id }));
        expect(await deleted).toEqual({
            channelId: ctx.general.id,
            threadId: null,
            messageId: mine.id,
        });

        const page = (
            await t.app.http.inject({
                method: 'GET',
                url: `/api/channels/${ctx.general.id}/messages`,
                headers: ctx.owner.headers,
            })
        ).json<MessagePage>();
        expect(page.messages.find((m) => m.id === mine.id)).toMatchObject({
            content: null,
            deletedAt: expect.any(String),
        });
    });

    it('toggles reactions and aggregates them per emoji', async () => {
        const a = await ctx.open(ctx.owner);
        const b = await ctx.open(ctx.member);
        const msg = ok<Message>(
            await send(a, { channelId: ctx.general.id, content: 'react to me' }),
        );
        ok(await a.socket.emitWithAck('reaction:toggle', { messageId: msg.id, emoji: '🌸' }));
        const seen = a.next('reaction:updated');
        const after = ok(
            await b.socket.emitWithAck('reaction:toggle', { messageId: msg.id, emoji: '🌸' }),
        );
        expect(after).toEqual([{ emoji: '🌸', userIds: [ctx.owner.id, ctx.member.id] }]);
        expect(await seen).toMatchObject({ messageId: msg.id, reactions: after });
        const removed = ok(
            await a.socket.emitWithAck('reaction:toggle', { messageId: msg.id, emoji: '🌸' }),
        );
        expect(removed).toEqual([{ emoji: '🌸', userIds: [ctx.member.id] }]);
    });

    it('includes a reply preview from the same channel only', async () => {
        const a = await ctx.open(ctx.owner);
        const parent = ok<Message>(
            await send(a, { channelId: ctx.general.id, content: 'original thought' }),
        );
        const reply = ok<Message>(
            await send(a, { channelId: ctx.general.id, content: 'agreed', replyToId: parent.id }),
        );
        expect(reply.replyTo).toMatchObject({
            id: parent.id,
            authorName: 'Owner',
            content: 'original thought',
        });

        const other = (
            await t.app.http.inject({
                method: 'POST',
                url: `/api/servers/${ctx.server.id}/channels`,
                headers: ctx.owner.headers,
                payload: { type: 'text', name: 'other' },
            })
        ).json<Channel>();
        const cross = await send(a, { channelId: other.id, content: 'x', replyToId: parent.id });
        expect(cross.ok).toBe(false);
    });

    it('attaches uploaded files once, only for the uploader', async () => {
        const a = await ctx.open(ctx.owner);
        const b = await ctx.open(ctx.member);
        const boundary = 'b0und';
        const upload = await t.app.http.inject({
            method: 'POST',
            url: `/api/channels/${ctx.general.id}/attachments`,
            headers: {
                ...ctx.owner.headers,
                'content-type': `multipart/form-data; boundary=${boundary}`,
            },
            payload: `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="../../notes plan.txt"\r\nContent-Type: text/plain\r\n\r\nhello\r\n--${boundary}--\r\n`,
        });
        const file = upload.json<Attachment>();
        expect(file).toMatchObject({ name: 'notes plan.txt', size: 5, mime: 'text/plain' });

        const stolen = await send(b, {
            channelId: ctx.general.id,
            content: '',
            attachmentIds: [file.id],
        });
        expect(stolen.ok).toBe(false);

        const msg = ok<Message>(
            await send(a, { channelId: ctx.general.id, attachmentIds: [file.id] }),
        );
        expect(msg.attachments).toEqual([file]);
        expect((await send(a, { channelId: ctx.general.id, attachmentIds: [file.id] })).ok).toBe(
            false,
        );

        const served = await t.app.http.inject({ method: 'GET', url: file.url });
        expect(served.body).toBe('hello');
        expect(served.headers['content-disposition']).toMatch(/^attachment/);
        expect(served.headers['x-content-type-options']).toBe('nosniff');
    });

    it('tracks read state per channel', async () => {
        const a = await ctx.open(ctx.owner);
        const b = await ctx.open(ctx.member);
        const msg = ok<Message>(await send(a, { channelId: ctx.general.id, content: 'unread?' }));
        const reads = async (u: TestUser) =>
            (
                await t.app.http.inject({
                    method: 'GET',
                    url: `/api/servers/${ctx.server.id}/reads`,
                    headers: u.headers,
                })
            ).json<ChannelRead[]>();
        expect(await reads(ctx.member)).toEqual([
            { channelId: ctx.general.id, lastReadId: null, lastMessageId: msg.id, mentionCount: 0 },
        ]);
        expect((await reads(ctx.owner))[0]!.lastReadId).toBe(msg.id);
        ok(
            await b.socket.emitWithAck('channel:read', {
                channelId: ctx.general.id,
                messageId: msg.id,
            }),
        );
        expect((await reads(ctx.member))[0]!.lastReadId).toBe(msg.id);
    });

    it('relays typing to others and rate-limits nudges', async () => {
        const a = await ctx.open(ctx.owner);
        const b = await ctx.open(ctx.member);
        const typing = b.next('typing');
        ok(await a.socket.emitWithAck('typing', { channelId: ctx.general.id }));
        expect(await typing).toEqual({
            channelId: ctx.general.id,
            userId: ctx.owner.id,
            name: 'Owner',
        });

        const nudged = b.next('nudge');
        ok(await a.socket.emitWithAck('nudge', { channelId: ctx.general.id }));
        expect(await nudged).toMatchObject({ userId: ctx.owner.id });
        const again = await a.socket.emitWithAck('nudge', { channelId: ctx.general.id });
        expect(again.ok ? null : again.error.code).toBe('CONFLICT');
    });

    it('stores mentions of members only, counts unread mentions and re-parses on edit', async () => {
        const a = await ctx.open(ctx.owner);
        const b = await ctx.open(ctx.member);
        const msg = ok<Message>(
            await send(a, {
                channelId: ctx.general.id,
                content: `hi <@${ctx.member.id}> and <@${ctx.stranger.id}>`,
            }),
        );
        expect(msg.mentions).toEqual([ctx.member.id]);
        const reads = async () =>
            (
                await t.app.http.inject({
                    method: 'GET',
                    url: `/api/servers/${ctx.server.id}/reads`,
                    headers: ctx.member.headers,
                })
            ).json<ChannelRead[]>();
        expect((await reads())[0]!.mentionCount).toBe(1);

        const edited = ok<Message>(
            await a.socket.emitWithAck('message:edit', {
                messageId: msg.id,
                content: 'never mind',
            }),
        );
        expect(edited.mentions).toEqual([]);
        expect((await reads())[0]!.mentionCount).toBe(0);

        const again = ok<Message>(
            await send(a, { channelId: ctx.general.id, content: `<@${ctx.member.id}> ping` }),
        );
        expect((await reads())[0]!.mentionCount).toBe(1);
        ok(
            await b.socket.emitWithAck('channel:read', {
                channelId: ctx.general.id,
                messageId: again.id,
            }),
        );
        expect((await reads())[0]!.mentionCount).toBe(0);
    });
});

describe('threads', () => {
    let ctx: Awaited<ReturnType<typeof setup>>;
    beforeEach(async () => {
        ctx = await setup();
    });
    afterEach(() => ctx.sockets.forEach((s) => s.socket.close()));

    const get = <T>(url: string) =>
        t.app.http
            .inject({ method: 'GET', url, headers: ctx.owner.headers })
            .then((r) => r.json<T>());

    it('keeps replies out of the channel, summarises them on the root and lists them', async () => {
        const a = await ctx.open(ctx.owner);
        const b = await ctx.open(ctx.member);
        const root = ok<Message>(await send(a, { channelId: ctx.general.id, content: 'plan?' }));
        const updated = b.next('message:updated');
        const reply = ok<Message>(
            await send(b, { channelId: ctx.general.id, content: 'tomatoes', threadId: root.id }),
        );
        expect(reply.threadId).toBe(root.id);
        expect(await updated).toMatchObject({
            id: root.id,
            thread: { replyCount: 1, participantIds: [ctx.member.id] },
        });
        ok(await send(a, { channelId: ctx.general.id, content: 'basil', threadId: root.id }));

        const channel = await get<MessagePage>(`/api/channels/${ctx.general.id}/messages`);
        expect(channel.messages.map((m) => m.content)).toEqual(['plan?']);
        expect(channel.messages[0]!.thread?.replyCount).toBe(2);

        const thread = await get<MessagePage & { root: Message }>(
            `/api/messages/${root.id}/thread`,
        );
        expect(thread.root.id).toBe(root.id);
        expect(thread.messages.map((m) => m.content)).toEqual(['tomatoes', 'basil']);

        const reads = await get<ChannelRead[]>(`/api/servers/${ctx.server.id}/reads`);
        expect(reads.find((r) => r.channelId === ctx.general.id)?.lastMessageId).toBe(root.id);
    });

    it('rejects nested threads, foreign roots and cross-thread replies, and updates on delete', async () => {
        const a = await ctx.open(ctx.owner);
        const root = ok<Message>(await send(a, { channelId: ctx.general.id, content: 'root' }));
        const other = ok<Message>(await send(a, { channelId: ctx.general.id, content: 'other' }));
        const reply = ok<Message>(
            await send(a, { channelId: ctx.general.id, content: 'r', threadId: root.id }),
        );
        const nested = await send(a, {
            channelId: ctx.general.id,
            content: 'x',
            threadId: reply.id,
        });
        expect(nested.ok).toBe(false);
        const cross = await send(a, {
            channelId: ctx.general.id,
            content: 'x',
            threadId: root.id,
            replyToId: other.id,
        });
        expect(cross.ok).toBe(false);

        const updated = a.next('message:updated');
        const deleted = a.next('message:deleted');
        ok(await a.socket.emitWithAck('message:delete', { messageId: reply.id }));
        expect(await deleted).toMatchObject({ messageId: reply.id, threadId: root.id });
        expect(await updated).toMatchObject({ id: root.id, thread: null });
    });
});

describe('uploads', () => {
    const upload = (u: TestUser, channelId: string, name = 'a.txt', body = 'hi') =>
        t.app.http.inject({
            method: 'POST',
            url: `/api/channels/${channelId}/attachments`,
            headers: { ...u.headers, 'content-type': 'multipart/form-data; boundary=xx' },
            payload: `--xx\r\nContent-Disposition: form-data; name="file"; filename="${name}"\r\nContent-Type: text/plain\r\n\r\n${body}\r\n--xx--\r\n`,
        });

    it('caps unsent uploads and lets the uploader remove one', async () => {
        const { owner, member, general } = await setup();
        const ids: string[] = [];
        for (let i = 0; i < 20; i++)
            ids.push((await upload(owner, general.id)).json<Attachment>().id);
        const capped = await upload(owner, general.id);
        expect(capped.statusCode).toBe(409);

        const notYours = await t.app.http.inject({
            method: 'DELETE',
            url: `/api/attachments/${ids[0]}`,
            headers: member.headers,
        });
        expect(notYours.statusCode).toBe(404);
        const removed = await t.app.http.inject({
            method: 'DELETE',
            url: `/api/attachments/${ids[0]}`,
            headers: owner.headers,
        });
        expect(removed.statusCode).toBe(204);
        expect((await upload(owner, general.id)).statusCode).toBe(201);
    });

    it('sweeps uploads that were never sent after a day, and serves downloads on request', async () => {
        const { owner, general } = await setup();
        const stale = (await upload(owner, general.id, 'stale.png', 'old')).json<Attachment>();
        const fresh = (await upload(owner, general.id, 'fresh.png', 'new')).json<Attachment>();
        await t.app.db.execute(
            sql`update attachments set created_at = now() - interval '25 hours' where id = ${stale.id}`,
        );

        await t.app.sweepOrphans();
        expect((await t.app.http.inject({ method: 'GET', url: stale.url })).statusCode).toBe(404);
        const kept = await t.app.http.inject({ method: 'GET', url: fresh.url });
        expect(kept.headers['content-disposition']).toMatch(/^inline/);
        const download = await t.app.http.inject({ method: 'GET', url: `${fresh.url}?download=1` });
        expect(download.headers['content-disposition']).toMatch(/^attachment/);
    });
});
