import { Device, FakeHandler } from 'mediasoup-client';
import * as fakeParameters from 'mediasoup-client/fakeParameters';
import { layerForWidth } from '@petal/protocol';
import { FakeSocket } from '#app/test/fakes';
import type { PetalSocket } from '#app/lib/socket';
import { VoiceSession, type SessionOptions } from './session';
import { idleVoice, signalingLog, voice } from './store';

const track = (kind: 'audio' | 'video', id = `${kind}-1`) =>
    ({
        id,
        kind,
        enabled: true,
        readyState: 'live',
        contentHint: '',
        addEventListener() {},
        removeEventListener() {},
        stop: vi.fn(),
        clone() {
            return this;
        },
    }) as unknown as MediaStreamTrack;

function setup(extra: Partial<SessionOptions> = {}) {
    const socket = new FakeSocket();
    let produced = 0;
    socket.acks = {
        'voice:join': () => ({
            channelId: 'v1',
            iceServers: [],
            routerRtpCapabilities: fakeParameters.generateRouterRtpCapabilities(),
            producers: [
                {
                    producerId: 'remote-mic',
                    userId: 'olive',
                    kind: 'audio',
                    source: 'mic',
                    paused: false,
                },
            ],
            participants: [],
        }),
        'voice:transport:create': () => fakeParameters.generateTransportRemoteParameters(),
        'voice:produce': () => ({ producerId: `mine-${produced++}` }),
        'voice:consume': (input: { producerId: string }) => ({
            ...fakeParameters.generateConsumerRemoteParameters({ codecMimeType: 'audio/opus' }),
            producerId: input.producerId,
            producerPaused: false,
            source: 'mic',
            userId: 'olive',
        }),
    };
    const media = {
        getUserMedia: vi.fn(async (c: MediaStreamConstraints) => {
            const t = track(c.video ? 'video' : 'audio');
            return {
                getAudioTracks: () => (c.audio ? [t] : []),
                getVideoTracks: () => (c.video ? [t] : []),
            } as unknown as MediaStream;
        }),
        getDisplayMedia: vi.fn(),
    };
    const session = new VoiceSession(socket as unknown as PetalSocket, {
        media,
        ...extra,
        createDevice: () =>
            Device.factory({ handlerFactory: FakeHandler.createFactory(fakeParameters) }),
    });
    return { socket, session, media };
}

beforeEach(() => {
    voice.set(idleVoice);
    signalingLog.set([]);
});

it('joins, consumes existing producers, produces the mic and logs the signaling', async () => {
    const { socket, session } = setup();
    await session.join('v1', 's1');
    const events = socket.emitted.map(([e]) => e);
    expect(events.slice(0, 3)).toEqual([
        'voice:join',
        'voice:transport:create',
        'voice:transport:create',
    ]);
    expect(events).toContain('voice:consume');
    expect(events).toContain('voice:consumer:resume');
    expect(socket.emitted.find(([e]) => e === 'voice:produce')?.[1]).toMatchObject({
        kind: 'audio',
        source: 'mic',
    });
    expect(voice.get()).toMatchObject({ status: 'connected', channelId: 'v1' });
    expect(voice.get().remotes.olive?.mic?.producerId).toBe('remote-mic');
    expect(signalingLog.get().some((l) => l.event === 'device.load')).toBe(true);
});

it('joins even when a listed producer closed before it could be consumed', async () => {
    const { socket, session } = setup();
    const join = socket.acks['voice:join']!;
    socket.acks['voice:join'] = async (input) => {
        const ack = (await join(input)) as { producers: { producerId: string }[] };
        return {
            ...ack,
            producers: [{ ...ack.producers[0]!, producerId: 'gone' }, ...ack.producers],
        };
    };
    const consume = socket.acks['voice:consume']!;
    socket.acks['voice:consume'] = (input: { producerId: string }) => {
        if (input.producerId === 'gone') throw new Error('Producer not found');
        return consume(input as never);
    };
    await session.join('v1', 's1');
    expect(voice.get()).toMatchObject({ status: 'connected', error: null });
    expect(voice.get().remotes.olive?.mic?.producerId).toBe('remote-mic');
    expect(signalingLog.get().some((l) => l.event === 'consume' && l.error)).toBe(true);
});

it('mutes through the producer and the server, and drops remote media when a producer closes', async () => {
    const { socket, session } = setup();
    await session.join('v1', 's1');
    await session.setMuted(true);
    expect(session.producers.get('mic')?.paused).toBe(true);
    expect(socket.emitted.filter(([e]) => e === 'voice:producer:pause').at(-1)?.[1]).toMatchObject({
        paused: true,
    });
    expect(socket.emitted.filter(([e]) => e === 'voice:state').at(-1)?.[1]).toEqual({
        muted: true,
        deafened: false,
    });

    socket.fire('voice:producer:closed', { producerId: 'remote-mic' });
    expect(voice.get().remotes.olive).toBeUndefined();
});

it('holds the mic back for push to talk without telling anyone it is muted', async () => {
    const { socket, session } = setup({ pushToTalk: true });
    await session.join('v1', 's1');
    const mic = session.producers.get('mic')!;
    const states = () => socket.emitted.filter(([e]) => e === 'voice:state');
    expect(mic.paused).toBe(true);
    expect(voice.get()).toMatchObject({ muted: false, pttIdle: true });

    await session.setPushToTalkIdle(false);
    expect(mic.paused).toBe(false);
    expect(socket.emitted.filter(([e]) => e === 'voice:producer:pause').at(-1)?.[1]).toMatchObject({
        paused: false,
    });
    expect(states()).toEqual([]);

    await session.setMuted(true);
    await session.setPushToTalkIdle(false);
    expect(mic.paused).toBe(true);
    expect(states().at(-1)?.[1]).toEqual({ muted: true, deafened: false });
});

it('retries the mic once after a signalling failure instead of calling the mic unavailable', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { socket, session } = setup();
    let attempts = 0;
    const produce = socket.acks['voice:produce']!;
    socket.acks['voice:produce'] = (input: never) => {
        if (attempts++ === 0) throw new Error('server went away');
        return produce(input);
    };
    await session.join('v1', 's1');
    expect(session.producers.get('mic')).toBeDefined();
    expect(voice.get().error).toBeNull();
    vi.useRealTimers();
});

it('consumes producers announced later and cleans up on leave', async () => {
    const { socket, session } = setup();
    await session.join('v1', 's1');
    socket.fire('voice:producer:new', {
        producerId: 'remote-2',
        userId: 'olive',
        kind: 'audio',
        source: 'mic',
        paused: false,
    });
    await vi.waitFor(() => expect(voice.get().remotes.olive?.mic?.producerId).toBe('remote-2'));
    await session.leave();
    expect(socket.emitted.at(-1)?.[0]).toBe('voice:leave');
    expect(session.producers.size).toBe(0);
    expect(session.send?.closed).toBe(true);
});

it('maps tile width to simulcast layers', () => {
    expect([200, 480, 1280].map(layerForWidth)).toEqual([0, 1, 2]);
});

it('drops its own mic when the server closes it and produces a new one on unmute', async () => {
    const { socket, session } = setup();
    await session.join('v1', 's1');
    const mic = session.producers.get('mic')!;
    socket.fire('voice:producer:closed', { producerId: mic.id });
    expect(session.producers.has('mic')).toBe(false);
    expect(mic.closed).toBe(true);
    expect(voice.get().local.mic).toBeUndefined();

    voice.set({ ...voice.get(), muted: true });
    await session.setMuted(false);
    expect(session.producers.get('mic')?.id).toBe('mine-1');
    expect(voice.get().muted).toBe(false);
    expect(socket.emitted.at(-1)).toEqual(['voice:state', { muted: false, deafened: false }]);
});

it('resumes on a new socket: consumes new producers and drops what ended meanwhile', async () => {
    const { socket, session } = setup();
    await session.join('v1', 's1');
    expect(voice.get().local.mic).toBeDefined();
    socket.acks['voice:resume'] = () => ({
        producers: [
            { producerId: 'late-mic', userId: 'bea', kind: 'audio', source: 'mic', paused: false },
        ],
        ownProducerIds: [],
    });
    await session.resume('v1');
    expect([...session.consumers.values()].map((e) => e.consumer.producerId)).toEqual(['late-mic']);
    expect(voice.get().local.mic).toBeUndefined();
    expect(session.producers.size).toBe(0);
});

it('restarts ICE on a failed transport and gives up to a rejoin if it stays down', async () => {
    const onTransportLost = vi.fn();
    const { socket, session } = setup({ onTransportLost });
    await session.join('v1', 's1');
    socket.acks['voice:transport:restartIce'] = () => ({
        iceParameters: fakeParameters.generateTransportRemoteParameters().iceParameters,
    });
    vi.useFakeTimers();
    try {
        session.recv!.emit('connectionstatechange', 'failed');
        await vi.advanceTimersByTimeAsync(0);
        expect(socket.emitted.filter(([e]) => e === 'voice:transport:restartIce')).toEqual([
            ['voice:transport:restartIce', { transportId: session.recv!.id }],
        ]);
        expect(voice.get().status).toBe('reconnecting');
        await vi.advanceTimersByTimeAsync(10_000);
        expect(onTransportLost).toHaveBeenCalledTimes(1);
    } finally {
        vi.useRealTimers();
    }
});

it('waits a moment before restarting ICE on a disconnected transport', async () => {
    const { socket, session } = setup();
    await session.join('v1', 's1');
    socket.acks['voice:transport:restartIce'] = () => ({
        iceParameters: fakeParameters.generateTransportRemoteParameters().iceParameters,
    });
    vi.useFakeTimers();
    try {
        session.send!.emit('connectionstatechange', 'disconnected');
        await vi.advanceTimersByTimeAsync(2_000);
        session.send!.emit('connectionstatechange', 'connected');
        await vi.advanceTimersByTimeAsync(5_000);
        expect(socket.emitted.map(([e]) => e)).not.toContain('voice:transport:restartIce');
    } finally {
        vi.useRealTimers();
    }
});

describe('screen share audio', () => {
    const display = (withAudio: boolean) =>
        ({
            getVideoTracks: () => [track('video', 'screen-1')],
            getAudioTracks: () => (withAudio ? [track('audio', 'display-audio')] : []),
        }) as unknown as MediaStream;

    it('sends native audio when the picked source gave none, and stops it with the share', async () => {
        const close = vi.fn();
        const stopScreenAudio = vi.fn();
        const screenAudio = vi.fn(async () => ({ track: track('audio', 'native-audio'), close }));
        const { socket, session, media } = setup({ screenAudio, stopScreenAudio });
        await session.join('v1', 's1');
        media.getDisplayMedia.mockResolvedValue(display(false));
        await session.startScreen();
        expect(screenAudio).toHaveBeenCalledOnce();
        const sources = socket.emitted
            .filter(([e]) => e === 'voice:produce')
            .map(([, input]) => (input as { source: string }).source);
        expect(sources).toEqual(['mic', 'screen', 'screen-audio']);

        await session.stopScreen();
        expect(close).toHaveBeenCalledOnce();
        expect(stopScreenAudio).toHaveBeenCalledOnce();
        expect(session.producers.has('screen-audio')).toBe(false);
    });

    it('keeps the browser track when the source has its own audio', async () => {
        const screenAudio = vi.fn();
        const { session, media } = setup({ screenAudio });
        await session.join('v1', 's1');
        media.getDisplayMedia.mockResolvedValue(display(true));
        await session.startScreen();
        expect(screenAudio).not.toHaveBeenCalled();
        expect(session.producers.get('screen-audio')?.track?.id).toBe('display-audio');
    });

    it('shares video alone when there is no native audio for the pick', async () => {
        const { session, media } = setup({ screenAudio: async () => null });
        await session.join('v1', 's1');
        media.getDisplayMedia.mockResolvedValue(display(false));
        await session.startScreen();
        expect(session.producers.has('screen')).toBe(true);
        expect(session.producers.has('screen-audio')).toBe(false);
    });
});
