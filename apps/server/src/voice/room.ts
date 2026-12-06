import type { types } from 'mediasoup';
import type {
    ConsumerOptionsDto,
    MediaSource,
    Participant,
    RemoteProducer,
    TransportOptionsDto,
    TransportStats,
} from '@petal/protocol';
import { AppError } from '#server/errors';
import { INITIAL_OUTGOING_BITRATE, mediaCodecs, SEND_MAX_INCOMING_BITRATE } from './config';
import type { WorkerSlot } from './workers';
import { strings } from '@petal/strings';

type ProducerData = {
    userId: string;
    source: MediaSource;
    [key: string]: unknown;
};

interface Peer {
    userId: string;
    socketId: string;
    muted: boolean;
    deafened: boolean;
    serverMuted: boolean;
    serverDeafened: boolean;
    transports: Map<string, types.WebRtcTransport>;
    producers: Map<string, types.Producer<ProducerData>>;
    consumers: Map<string, types.Consumer>;
}

export interface Moderation {
    serverMuted: boolean;
    serverDeafened: boolean;
}

const DEAFENED = strings.errors.voice.deafened;

export interface RoomEvents {
    speakers(speakers: Array<{ userId: string; volume: number }>): void;
    consumerClosed(socketId: string, consumerId: string): void;
    producerPaused(producerId: string, paused: boolean): void;
    transportState?(userId: string, direction: string, kind: 'ice' | 'dtls', state: string): void;
}

export class VoiceRoom {
    readonly peers = new Map<string, Peer>();
    private lastBytes = new Map<string, { at: number; sent: number; received: number }>();

    private constructor(
        readonly channelId: string,
        readonly serverId: string | null,
        private readonly router: types.Router,
        private readonly webRtcServer: types.WebRtcServer,
        private readonly levels: types.AudioLevelObserver,
        private readonly events: RoomEvents,
    ) {
        levels.on('volumes', (volumes) =>
            events.speakers(
                volumes.map(({ producer, volume }) => ({
                    userId: (producer.appData as unknown as ProducerData).userId,
                    volume,
                })),
            ),
        );
        levels.on('silence', () => events.speakers([]));
    }

    static async create(
        channelId: string,
        serverId: string | null,
        slot: WorkerSlot,
        events: RoomEvents,
    ) {
        const router = await slot.worker.createRouter({ mediaCodecs });
        const levels = await router.createAudioLevelObserver({
            maxEntries: 10,
            threshold: -70,
            interval: 300,
        });
        return new VoiceRoom(channelId, serverId, router, slot.webRtcServer, levels, events);
    }

    get rtpCapabilities() {
        return this.router.rtpCapabilities;
    }

    get empty() {
        return this.peers.size === 0;
    }

    private peer(userId: string): Peer {
        const peer = this.peers.get(userId);
        if (!peer) throw new AppError('BAD_REQUEST', strings.errors.voice.notInThisCall);
        return peer;
    }

    addPeer(userId: string, socketId: string, moderation: Moderation) {
        this.peers.set(userId, {
            userId,
            socketId,
            muted: moderation.serverMuted || moderation.serverDeafened,
            deafened: false,
            ...moderation,
            transports: new Map(),
            producers: new Map(),
            consumers: new Map(),
        });
    }

    rebind(userId: string, socketId: string) {
        this.peer(userId).socketId = socketId;
    }

    ownProducerIds(userId: string): string[] {
        return [...this.peer(userId).producers.keys()];
    }

    async restartIce(userId: string, transportId: string) {
        const transport = this.peer(userId).transports.get(transportId);
        if (!transport) throw new AppError('NOT_FOUND', strings.errors.voice.transportNotFound);
        return transport.restartIce();
    }

    removePeer(userId: string): string[] {
        const peer = this.peers.get(userId);
        if (!peer) return [];
        const producerIds = [...peer.producers.keys()];
        for (const t of peer.transports.values()) t.close();
        this.peers.delete(userId);
        return producerIds;
    }

    participants(): Participant[] {
        return [...this.peers.values()].map((p) => {
            const sources = [...p.producers.values()]
                .filter((pr) => !pr.closed)
                .map((pr) => pr.appData.source);
            return {
                userId: p.userId,
                muted: p.muted,
                deafened: p.deafened,
                serverMuted: p.serverMuted,
                serverDeafened: p.serverDeafened,
                camera: sources.includes('camera'),
                screen: sources.includes('screen'),
            };
        });
    }

    producersExcept(userId: string): RemoteProducer[] {
        return [...this.peers.values()]
            .filter((p) => p.userId !== userId)
            .flatMap((p) =>
                [...p.producers.values()].map((pr) => ({
                    producerId: pr.id,
                    userId: p.userId,
                    kind: pr.kind,
                    source: pr.appData.source,
                    paused: pr.paused,
                })),
            );
    }

    setState(userId: string, state: { muted: boolean; deafened: boolean }) {
        const peer = this.peer(userId);
        peer.deafened = state.deafened;
        peer.muted = state.muted || peer.serverMuted || peer.serverDeafened;
    }

    async moderate(userId: string, next: Moderation): Promise<string[]> {
        const peer = this.peer(userId);
        const wasDeafened = peer.serverDeafened;
        Object.assign(peer, next);
        const silenced = next.serverMuted || next.serverDeafened;
        if (silenced) peer.muted = true;
        const closed: string[] = [];
        if (silenced) {
            for (const producer of [...peer.producers.values()]) {
                if (producer.appData.source !== 'mic') continue;
                producer.close();
                peer.producers.delete(producer.id);
                closed.push(producer.id);
            }
        }
        if (next.serverDeafened !== wasDeafened) {
            for (const consumer of peer.consumers.values()) {
                if (consumer.kind !== 'audio') continue;
                if (next.serverDeafened) await consumer.pause();
                else await consumer.resume();
            }
        }
        return closed;
    }

    async createTransport(
        userId: string,
        direction: 'send' | 'recv',
    ): Promise<TransportOptionsDto> {
        const peer = this.peer(userId);
        for (const t of peer.transports.values()) {
            if (t.appData.direction === direction) t.close();
        }
        const transport = await this.router.createWebRtcTransport({
            webRtcServer: this.webRtcServer,
            enableUdp: true,
            enableTcp: true,
            preferUdp: true,
            initialAvailableOutgoingBitrate: INITIAL_OUTGOING_BITRATE,
            appData: { userId, direction },
        });
        if (direction === 'send') await transport.setMaxIncomingBitrate(SEND_MAX_INCOMING_BITRATE);
        peer.transports.set(transport.id, transport);
        transport.observer.on('close', () => peer.transports.delete(transport.id));
        transport.on('icestatechange', (state) =>
            this.events.transportState?.(userId, direction, 'ice', state),
        );
        transport.on('dtlsstatechange', (state) =>
            this.events.transportState?.(userId, direction, 'dtls', state),
        );
        return {
            id: transport.id,
            iceParameters: transport.iceParameters as unknown as Record<string, unknown>,
            iceCandidates: transport.iceCandidates as unknown as Array<Record<string, unknown>>,
            dtlsParameters: transport.dtlsParameters as unknown as Record<string, unknown>,
        };
    }

    async connectTransport(
        userId: string,
        transportId: string,
        dtlsParameters: types.DtlsParameters,
    ) {
        const transport = this.peer(userId).transports.get(transportId);
        if (!transport) throw new AppError('NOT_FOUND', strings.errors.voice.transportNotFound);
        await transport.connect({ dtlsParameters });
    }

    async produce(
        userId: string,
        input: {
            transportId: string;
            kind: types.MediaKind;
            rtpParameters: types.RtpParameters;
            source: MediaSource;
        },
    ): Promise<{
        producer: types.Producer<ProducerData>;
        superseded: Array<{ producerId: string; userId: string }>;
    }> {
        const peer = this.peer(userId);
        const transport = peer.transports.get(input.transportId);
        if (!transport || transport.appData.direction !== 'send')
            throw new AppError('NOT_FOUND', strings.errors.voice.sendTransportNotFound);
        const expected: types.MediaKind =
            input.source === 'mic' || input.source === 'screen-audio' ? 'audio' : 'video';
        if (input.kind !== expected)
            throw new AppError(
                'BAD_REQUEST',
                strings.errors.voice.wrongKind(input.source, expected),
            );
        if (input.source === 'mic' && (peer.serverMuted || peer.serverDeafened)) {
            throw new AppError(
                'FORBIDDEN',
                peer.serverDeafened ? DEAFENED : strings.errors.voice.muted,
            );
        }

        const superseded: Array<{ producerId: string; userId: string }> = [];
        for (const p of this.peers.values()) {
            for (const pr of p.producers.values()) {
                const replace =
                    p.userId === userId
                        ? pr.appData.source === input.source
                        : input.source === 'screen' &&
                          (pr.appData.source === 'screen' || pr.appData.source === 'screen-audio');
                if (replace) {
                    pr.close();
                    p.producers.delete(pr.id);
                    superseded.push({ producerId: pr.id, userId: p.userId });
                }
            }
        }

        const producer = await transport.produce<ProducerData>({
            kind: input.kind,
            rtpParameters: input.rtpParameters,
            appData: { userId, source: input.source },
        });
        peer.producers.set(producer.id, producer);
        producer.observer.on('close', () => peer.producers.delete(producer.id));
        if (input.source === 'mic') await this.levels.addProducer({ producerId: producer.id });
        return { producer, superseded };
    }

    closeProducer(userId: string, producerId: string): boolean {
        const peer = this.peer(userId);
        const producer = peer.producers.get(producerId);
        if (!producer) return false;
        producer.close();
        peer.producers.delete(producerId);
        return true;
    }

    async pauseProducer(userId: string, producerId: string, paused: boolean) {
        const producer = this.peer(userId).producers.get(producerId);
        if (!producer) throw new AppError('NOT_FOUND', strings.errors.voice.producerNotFound);
        if (paused) await producer.pause();
        else await producer.resume();
        this.events.producerPaused(producerId, paused);
    }

    async consume(
        userId: string,
        producerId: string,
        rtpCapabilities: types.RtpCapabilities,
    ): Promise<ConsumerOptionsDto> {
        const peer = this.peer(userId);
        const owner = [...this.peers.values()].find((p) => p.producers.has(producerId));
        const producer = owner?.producers.get(producerId);
        if (!producer || !owner)
            throw new AppError('NOT_FOUND', strings.errors.voice.producerNotFound);
        if (owner.userId === userId)
            throw new AppError('BAD_REQUEST', strings.errors.voice.ownProducer);
        if (!this.router.canConsume({ producerId, rtpCapabilities })) {
            throw new AppError('BAD_REQUEST', strings.errors.voice.incompatible);
        }
        const transport = [...peer.transports.values()].find((t) => t.appData.direction === 'recv');
        if (!transport) throw new AppError('BAD_REQUEST', strings.errors.voice.recvFirst);

        const consumer = await transport.consume({
            producerId,
            rtpCapabilities,
            paused: true,
            appData: { userId: owner.userId, source: producer.appData.source },
        });
        peer.consumers.set(consumer.id, consumer);
        const closed = () => {
            if (peer.consumers.delete(consumer.id))
                this.events.consumerClosed(peer.socketId, consumer.id);
        };
        consumer.on('producerclose', closed);
        consumer.on('transportclose', () => peer.consumers.delete(consumer.id));
        return {
            id: consumer.id,
            producerId,
            kind: consumer.kind,
            rtpParameters: consumer.rtpParameters as unknown as Record<string, unknown>,
            producerPaused: consumer.producerPaused,
            source: producer.appData.source,
            userId: owner.userId,
        };
    }

    async resumeConsumer(userId: string, consumerId: string) {
        const peer = this.peer(userId);
        const consumer = peer.consumers.get(consumerId);
        if (!consumer) throw new AppError('NOT_FOUND', strings.errors.voice.consumerNotFound);
        if (consumer.kind === 'audio' && peer.serverDeafened)
            throw new AppError('FORBIDDEN', DEAFENED);
        await consumer.resume();
    }

    async setConsumerLayers(userId: string, consumerId: string, spatialLayer: number) {
        const consumer = this.peer(userId).consumers.get(consumerId);
        if (!consumer) throw new AppError('NOT_FOUND', strings.errors.voice.consumerNotFound);
        if (consumer.type === 'simulcast')
            await consumer.setPreferredLayers({ spatialLayer, temporalLayer: 2 });
    }

    async stats(userId: string): Promise<TransportStats[]> {
        const out: TransportStats[] = [];
        for (const transport of this.peer(userId).transports.values()) {
            const [s] = await transport.getStats();
            if (!s) continue;
            const now = Date.now();
            const prev = this.lastBytes.get(transport.id);
            const secs = prev ? (now - prev.at) / 1000 : 0;
            this.lastBytes.set(transport.id, {
                at: now,
                sent: s.bytesSent,
                received: s.bytesReceived,
            });
            out.push({
                id: transport.id,
                direction: transport.appData.direction as 'send' | 'recv',
                iceState: s.iceState,
                dtlsState: s.dtlsState,
                bytesReceived: s.bytesReceived,
                bytesSent: s.bytesSent,
                recvBitrate:
                    prev && secs > 0
                        ? Math.round(((s.bytesReceived - prev.received) * 8) / secs)
                        : 0,
                sendBitrate:
                    prev && secs > 0 ? Math.round(((s.bytesSent - prev.sent) * 8) / secs) : 0,
                iceSelectedTuple: s.iceSelectedTuple
                    ? {
                          localAddress: s.iceSelectedTuple.localAddress,
                          localPort: s.iceSelectedTuple.localPort,
                          remoteIp: s.iceSelectedTuple.remoteIp,
                          remotePort: s.iceSelectedTuple.remotePort,
                          protocol: s.iceSelectedTuple.protocol,
                      }
                    : null,
            });
        }
        return out;
    }

    socketIds(): string[] {
        return [...this.peers.values()].map((p) => p.socketId);
    }

    close() {
        this.router.close();
    }
}
