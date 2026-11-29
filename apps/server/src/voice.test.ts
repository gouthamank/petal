import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Device, FakeHandler, types as client } from 'mediasoup-client';
import * as fakeParameters from 'mediasoup-client/fakeParameters';
import type {
    Invite,
    JoinVoiceAck,
    Participant,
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

const ok = <T>(res: { ok: boolean; data?: T; error?: unknown }) => {
    if (!res.ok) throw new Error(`expected ok, got ${JSON.stringify(res)}`);
    return res.data as T;
};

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

class Client {
    device!: Device;
    send?: client.Transport;
    recv?: client.Transport;
    constructor(readonly s: Sock) {}

    async join(channelId: string) {
        const ack = ok<JoinVoiceAck>(await this.s.socket.emitWithAck('voice:join', { channelId }));
        this.device = await Device.factory({
            handlerFactory: FakeHandler.createFactory(fakeParameters),
        });
        await this.device.load({
            routerRtpCapabilities: ack.routerRtpCapabilities as unknown as client.RtpCapabilities,
        });
        return ack;
    }

    async transport(direction: 'send' | 'recv') {
        const opts = ok<client.TransportOptions>(
            await this.s.socket.emitWithAck('voice:transport:create', { direction }),
        );
        const transport =
            direction === 'send'
                ? this.device.createSendTransport(opts)
                : this.device.createRecvTransport(opts);
        transport.on('connect', ({ dtlsParameters }, done, fail) => {
            this.s.socket
                .emitWithAck('voice:transport:connect', {
                    transportId: transport.id,
                    dtlsParameters: dtlsParameters as never,
                })
                .then((r) => (r.ok ? done() : fail(new Error(r.error.message))));
        });
        transport.on('produce', ({ kind, rtpParameters, appData }, done, fail) => {
            this.s.socket
                .emitWithAck('voice:produce', {
                    transportId: transport.id,
                    kind,
                    rtpParameters: rtpParameters as never,
                    source: appData.source as 'mic',
                })
                .then((r) =>
                    r.ok ? done({ id: r.data.producerId }) : fail(new Error(r.error.message)),
                );
        });
        if (direction === 'send') this.send = transport;
        else this.recv = transport;
        return transport;
    }

    async produce(kind: 'audio' | 'video', source: string) {
        const track = {
            id: `${source}-track`,
            kind,
            enabled: true,
            readyState: 'live',
            addEventListener() {},
            removeEventListener() {},
            stop() {},
            clone() {
                return this;
            },
        } as unknown as NonNullable<client.ProducerOptions['track']>;
        return this.send!.produce({ track, appData: { source } });
    }

    async consume(producerId: string) {
        const opts = ok<{
            id: string;
            producerId: string;
            kind: 'audio' | 'video';
            rtpParameters: unknown;
        }>(
            await this.s.socket.emitWithAck('voice:consume', {
                producerId,
                rtpCapabilities: this.device.rtpCapabilities as never,
            }),
        );
        const consumer = await this.recv!.consume({
            id: opts.id,
            producerId: opts.producerId,
            kind: opts.kind,
            rtpParameters: opts.rtpParameters as client.RtpParameters,
        });
        ok(await this.s.socket.emitWithAck('voice:consumer:resume', { consumerId: consumer.id }));
        return consumer;
    }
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
        await first.join(lounge.id);
        const ended = first.s.next('voice:ended');
        const second = new Client(await open(member));
        await second.join(lounge.id);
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
        const snapshot = await new Promise((resolve) => late.on('voice:participants', resolve));
        expect(snapshot).toMatchObject({
            channelId: lounge.id,
            participants: [{ userId: owner.id }],
        });
        late.close();
    });
});
