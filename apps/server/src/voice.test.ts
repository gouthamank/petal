import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Invite, Participant, Ready, ServerDetail, ServerSummary } from '@petal/protocol';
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

async function setup() {
    const owner = await createUser(t, 'Owner');
    const member = await createUser(t, 'Member');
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
    const lounge = detail.channels.find((c) => c.type === 'voice')!;
    const general = detail.channels.find((c) => c.type === 'text')!;
    return { owner, member, server, lounge, general };
}

describe('voice', () => {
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

    it('joins, produces, consumes and cleans up the room on leave', async () => {
        const { owner, member, lounge } = await setup();
        const a = new Client(await open(owner));
        const b = new Client(await open(member));

        const participantsSeen = b.s.next('voice:participants');
        await a.join(lounge.id);
        expect(await participantsSeen).toMatchObject({
            channelId: lounge.id,
            participants: [{ userId: owner.id, muted: false }],
        });

        await a.transport('send');
        const mic = await a.produce('audio', 'mic');

        const joinAck = await b.join(lounge.id);
        expect(joinAck.producers).toEqual([
            { producerId: mic.id, userId: owner.id, kind: 'audio', source: 'mic', paused: false },
        ]);
        await b.transport('recv');
        const consumer = await b.consume(mic.id);
        expect(consumer.producerId).toBe(mic.id);

        const newProducer = b.s.next('voice:producer:new');
        const cam = await a.produce('video', 'camera');
        expect(await newProducer).toMatchObject({
            producerId: cam.id,
            source: 'camera',
            userId: owner.id,
        });

        const closed = b.s.next('voice:producer:closed');
        ok(await a.s.socket.emitWithAck('voice:leave', {}));
        expect(await closed).toEqual({ producerId: expect.any(String) });
        ok(await b.s.socket.emitWithAck('voice:leave', {}));
        expect(t.app.voice.activeRooms()).toBe(0);
    });

    it('rejects text channels, non-members and signaling outside a call', async () => {
        const { owner, general, lounge } = await setup();
        const stranger = await createUser(t, 'Stranger');
        const a = await open(owner);
        const text = await a.socket.emitWithAck('voice:join', { channelId: general.id });
        expect(text.ok ? null : text.error.code).toBe('BAD_REQUEST');
        const s = await open(stranger);
        const outsider = await s.socket.emitWithAck('voice:join', { channelId: lounge.id });
        expect(outsider.ok ? null : outsider.error.code).toBe('NOT_FOUND');
        const early = await a.socket.emitWithAck('voice:transport:create', { direction: 'send' });
        expect(early.ok ? null : early.error.code).toBe('BAD_REQUEST');
    });

    it('lets a newer screen share replace an older one and relays mute state', async () => {
        const { owner, member, lounge } = await setup();
        const a = new Client(await open(owner));
        const b = new Client(await open(member));
        await a.join(lounge.id);
        await b.join(lounge.id);
        await a.transport('send');
        await b.transport('send');
        const first = await a.produce('video', 'screen');
        const closed = a.s.next('voice:producer:closed');
        await b.produce('video', 'screen');
        expect(await closed).toEqual({ producerId: first.id });

        const update = a.s.next('voice:participants');
        ok(await b.s.socket.emitWithAck('voice:state', { muted: true, deafened: false }));
        const { participants } = (await update) as { participants: Participant[] };
        expect(participants.find((p) => p.userId === member.id)).toMatchObject({
            muted: true,
            screen: true,
        });
        expect(participants.find((p) => p.userId === owner.id)).toMatchObject({ screen: false });
    });

    it('moves a user who joins from a second socket and drops kicked members', async () => {
        const { owner, member, server, lounge } = await setup();
        const first = new Client(await open(member));
        expect((await first.join(lounge.id)).moved).toBe(false);
        const ended = first.s.next('voice:ended');
        const second = new Client(await open(member));
        expect((await second.join(lounge.id)).moved).toBe(true);
        expect(await ended).toEqual({ reason: 'moved' });

        const kicked = second.s.next('voice:ended');
        await t.app.http.inject({
            method: 'DELETE',
            url: `/api/servers/${server.id}/members/${member.id}`,
            headers: owner.headers,
        });
        expect(await kicked).toEqual({ reason: 'removed' });
        expect(t.app.voice.activeRooms()).toBe(0);
    });

    it('reports transport stats and sends a voice snapshot on connect', async () => {
        const { owner, member, lounge } = await setup();
        const a = new Client(await open(owner));
        await a.join(lounge.id);
        await a.transport('send');
        await a.produce('audio', 'mic');
        const stats = ok<Array<{ direction: string; iceState: string }>>(
            await a.s.socket.emitWithAck('voice:stats', {}),
        );
        expect(stats).toEqual([
            expect.objectContaining({ direction: 'send', iceState: expect.any(String) }),
        ]);

        const { io } = await import('socket.io-client');
        const late = io(t.url, {
            transports: ['websocket'],
            auth: { token: member.token },
            reconnection: false,
        });
        const ready = await new Promise<Ready>((resolve) => late.on('ready', resolve));
        expect(ready.voice).toContainEqual(
            expect.objectContaining({
                channelId: lounge.id,
                participants: [expect.objectContaining({ userId: owner.id })],
            }),
        );
        late.close();
    });
});
