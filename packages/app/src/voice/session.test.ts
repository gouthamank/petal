import { Device, FakeHandler } from 'mediasoup-client';
import * as fakeParameters from 'mediasoup-client/fakeParameters';
import { layerForWidth } from '@petal/protocol';
import { FakeSocket } from '#app/test/fakes';
import type { PetalSocket } from '#app/lib/socket';
import { VoiceSession } from './session';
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

function setup() {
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
        noiseSuppression: false,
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
