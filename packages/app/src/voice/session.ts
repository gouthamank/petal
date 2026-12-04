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
import { strings } from '@petal/strings';
import {
    browserSuppression,
    createMicProcessor,
    type MicProcessor,
    type MicSettings,
} from '#app/audio/micProcessor';
import type { PetalSocket } from '#app/lib/socket';
import { idleVoice, logSignal, patchVoice, voice } from './store';

// Every Opus producer on a transport shares one payload type, so their fmtp params must match.
const OPUS_OPTIONS = { opusStereo: false, opusDtx: true, opusFec: true };

export const MIC_BLOCKED = strings.voice.errors.micBlocked;
export const MIC_UNAVAILABLE = strings.voice.errors.micUnavailable;

export const micConstraints = (
    deviceId: string | null | undefined,
    noiseSuppression: boolean,
): MediaTrackConstraints => ({
    deviceId: deviceId ? { exact: deviceId } : undefined,
    echoCancellation: true,
    autoGainControl: true,
    noiseSuppression,
});

export const cameraConstraints = (deviceId: string | null | undefined): MediaTrackConstraints => ({
    deviceId: deviceId ? { exact: deviceId } : undefined,
    width: { ideal: 1280 },
    height: { ideal: 720 },
    frameRate: { ideal: 30 },
});

export const isDenied = (err: unknown) =>
    (err as { name?: string } | null)?.name === 'NotAllowedError';

const MEDIA_ERRORS = new Set([
    'NotAllowedError',
    'NotFoundError',
    'NotReadableError',
    'OverconstrainedError',
    'SecurityError',
    'AbortError',
]);
const isMediaError = (err: unknown) =>
    MEDIA_ERRORS.has((err as { name?: string } | null)?.name ?? '');
const MIC_RETRY_MS = 1500;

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
}

const ICE_DISCONNECTED_WAIT_MS = 3_000;
const ICE_RESTART_TIMEOUT_MS = 10_000;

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
    private processor?: MicProcessor;
    private processorFailed = false;
    private rawMic?: MediaStreamTrack;
    private offs: Array<() => void> = [];
    private iceTimers = new Map<string, ReturnType<typeof setTimeout>>();
    private closed = false;
    private readonly media: MediaProvider;

    constructor(
        private readonly socket: PetalSocket,
        private readonly opts: SessionOptions = {},
    ) {
        this.media = opts.media ?? {
            getUserMedia: (c) => navigator.mediaDevices.getUserMedia(c),
            getDisplayMedia: (c) => navigator.mediaDevices.getDisplayMedia(c),
        };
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
            throw new Error(res.error.message);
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

        this.send = await this.createTransport('send');
        this.recv = await this.createTransport('recv');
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
            patchVoice({ error: isDenied(err) ? MIC_BLOCKED : MIC_UNAVAILABLE });
        }
    }

    private async createTransport(direction: 'send' | 'recv') {
        const opts = await this.request('voice:transport:create', { direction });
        const transport =
            direction === 'send'
                ? this.device!.createSendTransport({
                      ...(opts as unknown as types.TransportOptions),
                      iceServers: this.iceServers,
                  })
                : this.device!.createRecvTransport({
                      ...(opts as unknown as types.TransportOptions),
                      iceServers: this.iceServers,
                  });
        transport.on('connect', ({ dtlsParameters }, done, fail) => {
            this.request('voice:transport:connect', {
                transportId: transport.id,
                dtlsParameters: dtlsParameters as unknown as Record<string, unknown>,
            }).then(() => done(), fail);
        });
        if (direction === 'send') {
            transport.on('produce', ({ kind, rtpParameters, appData }, done, fail) => {
                this.request('voice:produce', {
                    transportId: transport.id,
                    kind,
                    rtpParameters: rtpParameters as unknown as Record<string, unknown>,
                    source: appData.source as MediaSource,
                }).then(({ producerId }) => done({ id: producerId }), fail);
            });
        }
        transport.on('connectionstatechange', (state) => {
            logSignal('·', `${direction}.connectionState`, state);
            this.watchIce(transport, state);
        });
        return transport;
    }

    private clearIceTimer(transport: types.Transport) {
        clearTimeout(this.iceTimers.get(transport.id));
        this.iceTimers.delete(transport.id);
    }

    // `disconnected` often heals by itself, so it gets a few seconds before an ICE restart; `failed` does not.
    private watchIce(transport: types.Transport, state: string) {
        if (this.closed) return;
        if (state === 'connected') {
            this.clearIceTimer(transport);
            if (voice.get().status === 'reconnecting' && this.socket.connected)
                patchVoice({ status: 'connected' });
        } else if (state === 'disconnected' && !this.iceTimers.has(transport.id)) {
            this.iceTimers.set(
                transport.id,
                setTimeout(() => void this.restartIce(transport), ICE_DISCONNECTED_WAIT_MS),
            );
        } else if (state === 'failed') {
            this.clearIceTimer(transport);
            void this.restartIce(transport);
        }
    }

    private async restartIce(transport: types.Transport) {
        if (this.closed || transport.closed || !this.socket.connected) return;
        patchVoice({ status: 'reconnecting' });
        try {
            const { iceParameters } = await this.request('voice:transport:restartIce', {
                transportId: transport.id,
            });
            await transport.restartIce({
                iceParameters: iceParameters as unknown as types.IceParameters,
            });
        } catch (err) {
            logSignal('·', 'restartIce', (err as Error).message, true);
        }
        this.clearIceTimer(transport);
        this.iceTimers.set(
            transport.id,
            setTimeout(() => {
                this.iceTimers.delete(transport.id);
                if (!this.closed && transport.connectionState !== 'connected')
                    this.opts.onTransportLost?.();
            }, ICE_RESTART_TIMEOUT_MS),
        );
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
                this.watchIce(transport, 'failed');
        }
    }

    private async consume(p: RemoteProducer) {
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

    private async micTrack(deviceId?: string | null): Promise<MediaStreamTrack> {
        const mic = this.opts.mic;
        const stream = await this.media.getUserMedia({
            audio: micConstraints(
                deviceId,
                !!mic && browserSuppression(mic.suppression, !this.processorFailed),
            ),
        });
        const raw = stream.getAudioTracks()[0]!;
        this.rawMic?.stop();
        this.rawMic = raw;
        if (!mic || this.processorFailed) return raw;
        if (this.processor) {
            this.processor.replaceSource(raw);
            return this.processor.track;
        }
        try {
            this.processor = await createMicProcessor(raw, mic);
            logSignal('·', 'mic', `processing on (${mic.suppression})`);
            return this.processor.track;
        } catch (err) {
            logSignal('·', 'mic', `processing unavailable: ${(err as Error).message}`, true);
            this.processorFailed = true;
            if (browserSuppression(mic.suppression, false))
                await raw.applyConstraints(micConstraints(deviceId, true)).catch(() => {});
            return raw;
        }
    }

    // Gate changes apply live; a suppression change reopens the mic, since browsers ignore it on a live track.
    async configureMic(mic: MicSettings) {
        const prev = this.opts.mic;
        this.opts.mic = mic;
        this.processor?.configure(mic);
        const ok = !this.processorFailed;
        if (
            !prev ||
            browserSuppression(prev.suppression, ok) === browserSuppression(mic.suppression, ok)
        )
            return;
        if (this.producers.has('mic')) await this.switchMic(this.opts.micId ?? null);
    }

    async startMic() {
        const track = await this.micTrack(this.opts.micId);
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
        const track = await this.micTrack(deviceId);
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
            audio: true,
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
        const audio = stream.getAudioTracks()[0];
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
        if (source === 'mic') this.rawMic?.stop();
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
        this.iceTimers.forEach((timer) => clearTimeout(timer));
        this.iceTimers.clear();
        this.offs.forEach((off) => off());
        for (const producer of this.producers.values()) {
            producer.track?.stop();
            producer.close();
        }
        this.producers.clear();
        this.rawMic?.stop();
        this.processor?.cleanup();
        this.consumers.forEach((c) => c.consumer.close());
        this.consumers.clear();
        this.send?.close();
        this.recv?.close();
        if (notify) await this.request('voice:leave', {}).catch(() => {});
    }
}
