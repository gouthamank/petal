import { Device, FakeHandler } from 'mediasoup-client';
import * as fakeParameters from 'mediasoup-client/fakeParameters';
import { FakeSocket } from '#app/test/fakes';
import type { PetalSocket } from '#app/lib/socket';
import { updatePrefs } from '#app/lib/prefs';
import {
    configureVoice,
    currentSession,
    joinVoice,
    leaveVoice,
    restoreCall,
    voiceDisconnected,
    voiceReconnected,
} from './controller';
import { idleVoice, voice } from './store';

function setup() {
    const socket = new FakeSocket();
    socket.acks = {
        'voice:join': () => ({
            channelId: 'v1',
            iceServers: [],
            routerRtpCapabilities: fakeParameters.generateRouterRtpCapabilities(),
            producers: [],
            participants: [],
        }),
        'voice:transport:create': () => fakeParameters.generateTransportRemoteParameters(),
    };
    configureVoice({
        media: {
            getUserMedia: async () => {
                throw Object.assign(new Error('no mic'), { name: 'NotFoundError' });
            },
            getDisplayMedia: async () => {
                throw new Error('no screen');
            },
        },
        createDevice: () =>
            Device.factory({ handlerFactory: FakeHandler.createFactory(fakeParameters) }),
    });
    return socket;
}

const joins = (socket: FakeSocket) => socket.emitted.filter(([e]) => e === 'voice:join').length;

beforeEach(() => voice.set(idleVoice));
afterEach(() => leaveVoice());

it('resumes the same session after a reconnect instead of rejoining', async () => {
    const socket = setup();
    await joinVoice(socket as unknown as PetalSocket, 'v1', 's1');
    expect(voice.get().status).toBe('connected');
    voiceDisconnected();
    expect(voice.get().status).toBe('reconnecting');

    socket.acks['voice:resume'] = () => ({ producers: [], ownProducerIds: [] });
    await voiceReconnected(socket as unknown as PetalSocket);
    expect(voice.get().status).toBe('connected');
    expect(joins(socket)).toBe(1);
});

it('rejoins from scratch when the server no longer holds the call', async () => {
    const socket = setup();
    await joinVoice(socket as unknown as PetalSocket, 'v1', 's1');
    voiceDisconnected();
    socket.acks['voice:resume'] = () => {
        throw new Error('That call has ended');
    };
    await voiceReconnected(socket as unknown as PetalSocket);
    expect(voice.get().status).toBe('connected');
    expect(joins(socket)).toBe(2);
});

it('rejoins the call from before a reload, deafened as it was', async () => {
    const socket = setup();
    sessionStorage.setItem(
        'petal.call',
        JSON.stringify({
            channelId: 'v1',
            serverId: 's1',
            muted: true,
            deafened: true,
            since: 1_000,
        }),
    );
    await restoreCall(socket as unknown as PetalSocket);
    expect(joins(socket)).toBe(1);
    expect(voice.get()).toMatchObject({
        status: 'connected',
        channelId: 'v1',
        deafened: true,
        since: 1_000,
    });
    expect(JSON.parse(sessionStorage.getItem('petal.call')!)).toMatchObject({ channelId: 'v1' });

    await leaveVoice();
    expect(sessionStorage.getItem('petal.call')).toBeNull();
    await restoreCall(socket as unknown as PetalSocket);
    expect(joins(socket)).toBe(1);
});

it('follows a microphone picked in settings during a call', async () => {
    const socket = setup();
    await joinVoice(socket as unknown as PetalSocket, 'v1', 's1');
    const switchMic = vi.spyOn(currentSession()!, 'switchMic').mockResolvedValue();
    updatePrefs({ micId: 'mic-2' });
    expect(switchMic).toHaveBeenCalledWith('mic-2');
    updatePrefs({ micId: null });
});
