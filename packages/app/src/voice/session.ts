import { Device, types } from 'mediasoup-client';
import {
    layerForWidth,
    type Ack,
    type ClientEventAck,
    type ClientEventInput,
    type ClientEventName,
    type ConsumerOptionsDto,
    type MediaSource,
    type RemoteProducer,
} from '@petal/protocol';
import type { MicSettings } from '#app/audio/micProcessor';
import type { PetalSocket } from '#app/lib/socket';
import {
    isMediaError,
    mediaErrorText,
    MIC_RETRY_MS,
    MIC_UNAVAILABLE,
    MicSource,
    OPUS_OPTIONS,
} from './mic';
import { idleVoice, logSignal, patchVoice, voice } from './store';
import { createTransport, IceWatch, type TransportHost } from './transports';
import { AckFailure } from '#app/lib/errors';
import type { ScreenAudio } from './screenAudio';

export const cameraConstraints = (deviceId: string | null | undefined): MediaTrackConstraints => ({
    deviceId: deviceId ? { exact: deviceId } : undefined,
    width: { ideal: 1280 },
    height: { ideal: 720 },
    frameRate: { ideal: 30 },
});

export interface MediaProvider {
    getUserMedia(constraints: MediaStreamConstraints): Promise<MediaStream>;
    getDisplayMedia(constraints: DisplayMediaStreamOptions): Promise<MediaStream>;
}

export interface SessionOptions {
    media?: MediaProvider;
    createDevice?: () => Promise<Device>;
    // Without it the raw mic is sent as is, which tests rely on.
    mic?: MicSettings;
    pushToTalk?: boolean;
    micId?: string | null;
    cameraId?: string | null;
    // Called when ICE restart could not bring a transport back, so the caller can rejoin from scratch.
    onTransportLost?: () => void;
    // Native screen-share audio (desktop), used when the picked source gave getDisplayMedia none.
    screenAudio?: () => Promise<ScreenAudio | null>;
    stopScreenAudio?: () => void;
}

const CAMERA_ENCODINGS: types.RtpEncodingParameters[] = [
    { rid: 'r0', maxBitrate: 150_000, scaleResolutionDownBy: 4 },
    { rid: 'r1', maxBitrate: 450_000, scaleResolutionDownBy: 2 },
    { rid: 'r2', maxBitrate: 1_200_000, scaleResolutionDownBy: 1 },
];

interface ConsumerEntry {
    consumer: types.Consumer;
    userId: string;
    source: MediaSource;
    layer?: number;
}

export class VoiceSession {
    device?: Device;
    private iceServers: RTCIceServer[] = [];
    // The join took the call over from another client of the same account.
    moved = false;
    send?: types.Transport;
    recv?: types.Transport;
    readonly producers = new Map<MediaSource, types.Producer>();
    readonly consumers = new Map<string, ConsumerEntry>();
    private offs: Array<() => void> = [];
    private closed = false;
    private readonly media: MediaProvider;
    private readonly mic: MicSource;
    private readonly host: TransportHost;
    private readonly ice: IceWatch;
    private screenAudio?: ScreenAudio;

    constructor(
        private readonly socket: PetalSocket,
        private readonly opts: SessionOptions = {},
    ) {
        this.media = opts.media ?? {
            getUserMedia: (c) => navigator.mediaDevices.getUserMedia(c),
            getDisplayMedia: (c) => navigator.mediaDevices.getDisplayMedia(c),
        };
        this.mic = new MicSource(
            (c) => this.media.getUserMedia(c),
            () => this.opts.mic,
        );
        this.host = {
            request: (event, input) => this.request(event, input),
            closed: () => this.closed,
            socketConnected: () => this.socket.connected,
            onLost: () => this.opts.onTransportLost?.(),
        };
        this.ice = new IceWatch(this.host);
    }

    private async request<E extends ClientEventName>(
        event: E,
        input: ClientEventInput<E>,
    ): Promise<ClientEventAck<E>> {
        logSignal('→', event, input);
        // Socket.io's typings can't follow the generic event name, so the ack is cast back to its known shape.
        const timed = this.socket.timeout(15_000);
        const emit = timed.emitWithAck as unknown as (
            event: string,
            input: unknown,
        ) => Promise<Ack<ClientEventAck<E>>>;
        const res = await emit.call(timed, event, input);
        if (!res.ok) {
            logSignal('←', event, res.error.message, true);
            throw new AckFailure(res.error.code, res.error.message);
        }
        logSignal('←', event, res.data);
        return res.data;
    }

    private listen<
        E extends
            | 'voice:producer:new'
            | 'voice:producer:closed'
            | 'voice:producer:paused'
            | 'voice:consumer:closed'
            | 'voice:speakers',
    >(event: E, handler: (payload: never) => void) {
        const wrapped = (payload: unknown) => {
            logSignal('←', event, payload);
            handler(payload as never);
        };
        this.socket.on(event, wrapped as never);
        this.offs.push(() => this.socket.off(event, wrapped as never));
    }

    async join(channelId: string, serverId: string | null) {
        patchVoice({
            ...idleVoice,
            status: 'joining',
            channelId,
            serverId,
            pttIdle: !!this.opts.pushToTalk,
        });
        const ack = await this.request('voice:join', { channelId });
        this.iceServers = ack.iceServers;
        this.moved = ack.moved;
        this.device = await (this.opts.createDevice ?? (() => Device.factory()))();
        await this.device.load({
            routerRtpCapabilities: ack.routerRtpCapabilities as unknown as types.RtpCapabilities,
        });
        logSignal('·', 'device.load', {
            handler: this.device.handlerName,
            audio: this.device.canProduce('audio'),
            video: this.device.canProduce('video'),
        });

        this.listen('voice:producer:new', (p: RemoteProducer) => void this.consume(p));
        this.listen('voice:consumer:closed', ({ consumerId }: { consumerId: string }) =>
            this.dropConsumer(consumerId),
        );
        this.listen('voice:producer:closed', ({ producerId }: { producerId: string }) => {
            for (const [id, entry] of this.consumers)
                if (entry.consumer.producerId === producerId) this.dropConsumer(id);
            for (const [source, producer] of this.producers)
                if (producer.id === producerId) this.forgetProducer(source);
        });
        this.listen(
            'voice:producer:paused',
            ({ producerId, paused }: { producerId: string; paused: boolean }) => {
                for (const entry of this.consumers.values()) {
                    if (entry.consumer.producerId === producerId) this.setRemote(entry, { paused });
                }
            },
        );
        this.listen(
            'voice:speakers',
            ({ speakers }: { speakers: Array<{ userId: string; volume: number }> }) =>
                patchVoice({
                    speaking: Object.fromEntries(speakers.map((s) => [s.userId, s.volume])),
                }),
        );

        this.send = await createTransport(
            this.device,
            'send',
            this.iceServers,
            this.host,
            this.ice,
        );
        this.recv = await createTransport(
            this.device,
            'recv',
            this.iceServers,
            this.host,
            this.ice,
        );
        patchVoice({ status: 'connected', since: Date.now() });
        await Promise.all(ack.producers.map((p) => this.consume(p)));
        if (voice.get().serverMuted || voice.get().serverDeafened) return;
        await this.startMicOrReport();
    }

    // Only a media error means the mic itself is the problem; a signalling hiccup gets one more try.
    async startMicOrReport(retry = true): Promise<void> {
        try {
            await this.startMic();
            if (voice.get().error) patchVoice({ error: null });
        } catch (err) {
            logSignal('·', 'mic', (err as Error).message, true);
            if (this.closed) return;
            if (retry && !isMediaError(err)) {
                await new Promise((r) => setTimeout(r, MIC_RETRY_MS));
                return this.startMicOrReport(false);
            }
            patchVoice({ error: isMediaError(err) ? mediaErrorText(err, 'mic') : MIC_UNAVAILABLE });
        }
    }

    // Picks the call back up on a new socket: consume what started meanwhile, drop what ended.
    async resume(channelId: string) {
        const { producers, ownProducerIds } = await this.request('voice:resume', { channelId });
        const live = new Set(producers.map((p) => p.producerId));
        for (const [id, entry] of this.consumers)
            if (!live.has(entry.consumer.producerId)) this.dropConsumer(id);
        const consumed = new Set([...this.consumers.values()].map((e) => e.consumer.producerId));
        await Promise.all(
            producers.filter((p) => !consumed.has(p.producerId)).map((p) => this.consume(p)),
        );
        const mine = new Set(ownProducerIds);
        for (const [source, producer] of this.producers)
            if (!mine.has(producer.id)) this.forgetProducer(source);
        for (const transport of [this.send, this.recv]) {
            if (transport && transport.connectionState !== 'connected')
                this.ice.watch(transport, 'failed');
        }
    }

    // A producer can close between being announced and being consumed; that one is skipped, not the call.
    private async consume(p: RemoteProducer) {
        try {
            await this.consumeOrThrow(p);
        } catch (err) {
            if (!this.closed)
                logSignal('·', 'consume', `${p.producerId}: ${(err as Error).message}`, true);
        }
    }

    private async consumeOrThrow(p: RemoteProducer) {
        if (!this.recv || !this.device) return;
        const opts: ConsumerOptionsDto = await this.request('voice:consume', {
            producerId: p.producerId,
            rtpCapabilities: this.device.recvRtpCapabilities as unknown as Record<string, unknown>,
        });
        const consumer = await this.recv.consume({
            id: opts.id,
            producerId: opts.producerId,
            kind: opts.kind,
            rtpParameters: opts.rtpParameters as unknown as types.RtpParameters,
        });
        const entry: ConsumerEntry = { consumer, userId: opts.userId, source: opts.source };
        this.consumers.set(consumer.id, entry);
        this.setRemote(entry, { paused: opts.producerPaused });
        // A moderator-deafened listener is refused audio; the server resumes it on undeafen.
        await this.request('voice:consumer:resume', { consumerId: consumer.id }).catch(() => {});
    }

    private setRemote(entry: ConsumerEntry, extra: { paused?: boolean } = {}) {
        patchVoice((s) => {
            const user = { ...s.remotes[entry.userId] };
            const prev = user[entry.source];
            user[entry.source] = {
                consumerId: entry.consumer.id,
                producerId: entry.consumer.producerId,
                track: entry.consumer.track,
                paused: extra.paused ?? prev?.paused ?? false,
            };
            return { remotes: { ...s.remotes, [entry.userId]: user } };
        });
    }

    private dropConsumer(consumerId: string) {
        const entry = this.consumers.get(consumerId);
        if (!entry) return;
        entry.consumer.close();
        this.consumers.delete(consumerId);
        patchVoice((s) => {
            const user = { ...s.remotes[entry.userId] };
            if (user[entry.source]?.consumerId === consumerId) delete user[entry.source];
            const remotes = { ...s.remotes, [entry.userId]: user };
            if (!Object.keys(user).length) delete remotes[entry.userId];
            return { remotes };
        });
    }

    // Gate changes apply live; a suppression change reopens the mic, since browsers ignore it on a live track.
    async configureMic(mic: MicSettings) {
        const prev = this.opts.mic;
        this.opts.mic = mic;
        if (!this.mic.configure(prev, mic)) return;
        if (this.producers.has('mic')) await this.switchMic(this.opts.micId ?? null);
    }

    async startMic() {
        const track = await this.mic.open(this.opts.micId);
        const producer = await this.send!.produce({
            track,
            codecOptions: OPUS_OPTIONS,
            appData: { source: 'mic' },
        });
        this.producers.set('mic', producer);
        patchVoice((s) => ({ local: { ...s.local, mic: track } }));
        if (voice.get().muted) await this.setMuted(true);
        else await this.syncMicPause();
    }

    async setPushToTalkIdle(idle: boolean) {
        patchVoice({ pttIdle: idle });
        await this.syncMicPause();
    }

    private async syncMicPause() {
        const producer = this.producers.get('mic');
        if (!producer) return;
        const paused = voice.get().muted || voice.get().pttIdle;
        if (producer.paused === paused) return;
        if (paused) producer.pause();
        else producer.resume();
        await this.request('voice:producer:pause', { producerId: producer.id, paused });
    }

    async switchMic(deviceId: string | null) {
        this.opts.micId = deviceId;
        const producer = this.producers.get('mic');
        if (!producer) return;
        const track = await this.mic.open(deviceId);
        if (producer.track !== track) await producer.replaceTrack({ track });
    }

    async setMuted(muted: boolean) {
        const producer = this.producers.get('mic');
        if (!producer && !muted && this.send && !this.closed) {
            patchVoice({ muted });
            await this.startMic().catch((err: unknown) => {
                patchVoice({ muted: true });
                throw err;
            });
        }
        patchVoice({ muted });
        await this.syncMicPause();
        await this.request('voice:state', { muted, deafened: voice.get().deafened });
    }

    async setDeafened(deafened: boolean) {
        patchVoice({ deafened });
        if (deafened && !voice.get().muted) await this.setMuted(true);
        else await this.request('voice:state', { muted: voice.get().muted, deafened });
    }

    async enableCamera(deviceId: string | null = this.opts.cameraId ?? null) {
        this.opts.cameraId = deviceId;
        const stream = await this.media.getUserMedia({ video: cameraConstraints(deviceId) });
        const track = stream.getVideoTracks()[0]!;
        const existing = this.producers.get('camera');
        if (existing) {
            existing.track?.stop();
            await existing.replaceTrack({ track });
        } else {
            const producer = await this.send!.produce({
                track,
                encodings: CAMERA_ENCODINGS,
                codecOptions: { videoGoogleStartBitrate: 1000 },
                appData: { source: 'camera' },
            });
            this.producers.set('camera', producer);
        }
        patchVoice((s) => ({ local: { ...s.local, camera: track } }));
    }

    async disableCamera() {
        await this.closeProducer('camera');
    }

    async startScreen() {
        const stream = await this.media.getDisplayMedia({
            video: { frameRate: { ideal: 30 } },
            // Keeps Petal's own call audio out of a shared system or tab sound, where supported.
            audio: { restrictOwnAudio: true } as MediaTrackConstraints,
        });
        const video = stream.getVideoTracks()[0]!;
        video.contentHint = 'detail';
        const producer = await this.send!.produce({
            track: video,
            encodings: [{ maxBitrate: 2_500_000 }],
            appData: { source: 'screen' },
        });
        this.producers.set('screen', producer);
        video.addEventListener('ended', () => void this.stopScreen());
        const native = stream.getAudioTracks().length ? null : await this.opts.screenAudio?.();
        if (native) this.screenAudio = native;
        const audio = stream.getAudioTracks()[0] ?? native?.track;
        if (audio) {
            this.producers.set(
                'screen-audio',
                await this.send!.produce({
                    track: audio,
                    codecOptions: OPUS_OPTIONS,
                    appData: { source: 'screen-audio' },
                }),
            );
        }
        patchVoice((s) => ({ local: { ...s.local, screen: video } }));
    }

    async stopScreen() {
        this.screenAudio?.close();
        this.screenAudio = undefined;
        this.opts.stopScreenAudio?.();
        await this.closeProducer('screen-audio');
        await this.closeProducer('screen');
    }

    // The server closed it (moderator mute or a revoked permission), so there is nothing to signal.
    private forgetProducer(source: MediaSource) {
        const producer = this.producers.get(source);
        if (!producer) return;
        this.producers.delete(source);
        producer.close();
        // The processed mic track is reused by the next startMic, so only the raw input stops.
        if (source === 'mic') this.mic.stopRaw();
        else producer.track?.stop();
        patchVoice((s) => {
            const local = { ...s.local };
            delete local[source];
            return { local };
        });
    }

    private async closeProducer(source: MediaSource) {
        const producer = this.producers.get(source);
        if (!producer) return;
        this.producers.delete(source);
        producer.track?.stop();
        producer.close();
        patchVoice((s) => {
            const local = { ...s.local };
            delete local[source];
            return { local };
        });
        if (!this.closed)
            await this.request('voice:producer:close', { producerId: producer.id }).catch(() => {});
    }

    async setPreferredWidth(consumerId: string, width: number) {
        const entry = this.consumers.get(consumerId);
        if (!entry || entry.consumer.kind !== 'video' || entry.source !== 'camera') return;
        const layer = layerForWidth(width);
        if (entry.layer === layer) return;
        entry.layer = layer;
        await this.request('voice:consumer:layers', { consumerId, spatialLayer: layer }).catch(
            () => {},
        );
    }

    async leave(notify = true) {
        if (this.closed) return;
        this.closed = true;
        this.ice.dispose();
        this.offs.forEach((off) => off());
        for (const producer of this.producers.values()) {
            producer.track?.stop();
            producer.close();
        }
        this.producers.clear();
        this.mic.close();
        this.consumers.forEach((c) => c.consumer.close());
        this.consumers.clear();
        this.send?.close();
        this.recv?.close();
        if (notify) await this.request('voice:leave', {}).catch(() => {});
    }
}
