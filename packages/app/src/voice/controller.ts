import { prefs } from '#app/lib/prefs';
import type { PetalSocket } from '#app/lib/socket';
import { flash } from '#app/lib/status';
import { isDenied, VoiceSession, type SessionOptions } from './session';
import { idleVoice, logSignal, patchVoice, voice } from './store';

let session: VoiceSession | null = null;
let socketRef: PetalSocket | null = null;
let sessionOptions: Omit<SessionOptions, 'noiseSuppression' | 'micId' | 'cameraId'> = {};

export const currentSession = () => session;

export function configureVoice(options: typeof sessionOptions) {
    sessionOptions = options;
}

const errorText = (err: unknown) =>
    (err instanceof Error ? err.message : String(err)).toLowerCase();

export async function joinVoice(socket: PetalSocket, channelId: string, serverId: string | null) {
    if (voice.get().channelId === channelId && voice.get().status === 'connected') return;
    await leaveVoice();
    socketRef = socket;
    const p = prefs.get();
    const s = new VoiceSession(socket, {
        ...sessionOptions,
        noiseSuppression: p.noiseSuppression,
        micId: p.micId,
        cameraId: p.cameraId,
    });
    session = s;
    try {
        await s.join(channelId, serverId);
        if (session === s && prefs.get().pushToTalk) await s.setMuted(true);
    } catch (err) {
        if (session === s) {
            await s.leave(false);
            session = null;
            patchVoice({ ...idleVoice, status: 'error', error: errorText(err) });
            flash(`could not join voice: ${errorText(err)}`, 'error');
        }
    }
}

export async function leaveVoice() {
    const s = session;
    session = null;
    if (s) await s.leave();
    patchVoice(idleVoice);
}

export async function endVoice(reason: string) {
    const s = session;
    session = null;
    if (s) await s.leave(false);
    patchVoice(idleVoice);
    flash(
        reason === 'moved' ? 'voice moved to another window' : 'you were disconnected from voice',
        'error',
    );
}

export function voiceDisconnected() {
    if (voice.get().status === 'connected') {
        patchVoice({ status: 'reconnecting' });
        logSignal('·', 'socket', 'disconnected, will rejoin', true);
    }
}

export async function voiceReconnected(socket: PetalSocket) {
    const { status, channelId, serverId, muted, deafened, since } = voice.get();
    if (status !== 'reconnecting' || !channelId) return;
    const old = session;
    session = null;
    await old?.leave(false);
    await joinVoice(socket, channelId, serverId);
    if (session && since) patchVoice({ since });
    if (session && (muted || deafened)) {
        await run(() => session!.setDeafened(deafened));
        await run(() => session!.setMuted(muted));
    }
}

async function run(fn: () => Promise<void>, denied?: string) {
    try {
        await fn();
    } catch (err) {
        if (!isDenied(err)) flash(errorText(err), 'error');
        else if (denied) flash(denied, 'error');
    }
}

export const toggleMute = () =>
    run(async () => {
        if (prefs.get().pushToTalk) return;
        await session?.setMuted(!voice.get().muted);
    });

let talking = false;

export function pushToTalk(held: boolean) {
    if (held === talking || !session || voice.get().status !== 'connected') return;
    if (held && voice.get().deafened) return;
    talking = held;
    void run(async () => session?.setMuted(!held));
}

export const setPushToTalk = (on: boolean) =>
    run(async () => {
        talking = false;
        if (session && voice.get().status === 'connected') await session.setMuted(on);
    });

export const toggleDeafen = () =>
    run(async () => {
        if (!session) return;
        const next = !voice.get().deafened;
        await session.setDeafened(next);
        if (!next && voice.get().muted) await session.setMuted(false);
    });

export const toggleCamera = () =>
    run(async () => {
        if (!session) return;
        if (voice.get().local.camera) await session.disableCamera();
        else await session.enableCamera(prefs.get().cameraId);
    }, 'camera blocked, check your system privacy settings');

export const toggleScreen = () =>
    run(async () => {
        if (!session) return;
        if (voice.get().local.screen) await session.stopScreen();
        else await session.startScreen();
    });

export const switchMic = (deviceId: string | null) => run(async () => session?.switchMic(deviceId));

export const switchCamera = (deviceId: string | null) =>
    run(async () => {
        if (session && voice.get().local.camera) await session.enableCamera(deviceId);
    });

export const preferWidth = (consumerId: string, width: number) =>
    void session?.setPreferredWidth(consumerId, width);

export const voiceSocket = () => socketRef;
