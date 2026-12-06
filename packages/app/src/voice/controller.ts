import type { Participant } from '@petal/protocol';
import { strings } from '@petal/strings';
import { micSettings, prefs } from '#app/lib/prefs';
import type { PetalSocket } from '#app/lib/socket';
import { flash } from '#app/lib/status';
import { AckFailure, errorMessage } from '#app/lib/errors';
import { isDenied, isMediaError, mediaErrorText } from './mic';
import { VoiceSession, type SessionOptions } from './session';
import { idleVoice, logSignal, patchVoice, voice } from './store';

const errors = strings.voice.errors;
const moderation = strings.voice.moderation;

let session: VoiceSession | null = null;
let socketRef: PetalSocket | null = null;
let sessionOptions: Omit<SessionOptions, 'mic' | 'pushToTalk' | 'micId' | 'cameraId'> = {};

export const currentSession = () => session;

export function configureVoice(options: typeof sessionOptions) {
    sessionOptions = options;
}

let lastMic = JSON.stringify(micSettings(prefs.get()));
let { micId: lastMicId, cameraId: lastCameraId } = prefs.get();
// Settings is the only place to pick devices, so a live call follows whatever is chosen there.
prefs.subscribe(() => {
    const p = prefs.get();
    const mic = micSettings(p);
    const key = JSON.stringify(mic);
    if (key !== lastMic) {
        lastMic = key;
        void session?.configureMic(mic).catch(() => {});
    }
    if (p.micId !== lastMicId) {
        lastMicId = p.micId;
        void switchMic(p.micId);
    }
    if (p.cameraId !== lastCameraId) {
        lastCameraId = p.cameraId;
        void switchCamera(p.cameraId);
    }
});

export async function joinVoice(socket: PetalSocket, channelId: string, serverId: string | null) {
    if (voice.get().channelId === channelId && voice.get().status === 'connected') return;
    await leaveVoice();
    socketRef = socket;
    const p = prefs.get();
    const s = new VoiceSession(socket, {
        ...sessionOptions,
        mic: micSettings(p),
        pushToTalk: p.pushToTalk,
        micId: p.micId,
        cameraId: p.cameraId,
        onTransportLost: () => {
            if (session !== s) return;
            logSignal('·', 'ice', 'restart did not recover, rejoining', true);
            patchVoice({ status: 'reconnecting' });
            void rejoin(socket);
        },
    });
    session = s;
    try {
        await s.join(channelId, serverId);
        if (session === s && s.moved) flash(errors.movedHere);
    } catch (err) {
        if (session === s) {
            await s.leave(false);
            session = null;
            const reason = errorMessage(err, '');
            const text = reason ? errors.join(reason) : errors.joinFailed;
            patchVoice({ ...idleVoice, status: 'error', error: text });
            flash(text, 'error');
        }
    }
}

export async function leaveVoice() {
    const s = session;
    session = null;
    if (s) await s.leave();
    patchVoice(idleVoice);
}

const endings: Record<string, string> = {
    moved: errors.moved,
    disconnected: errors.disconnectedByModerator,
};

export async function endVoice(reason: string) {
    const s = session;
    session = null;
    if (s) await s.leave(false);
    patchVoice(idleVoice);
    // A move is the person's own doing elsewhere, not a failure.
    flash(endings[reason] ?? errors.disconnected, reason === 'moved' ? 'info' : 'error');
}

export async function moveVoice(socket: PetalSocket, channelId: string, serverId: string) {
    const { muted, deafened } = voice.get();
    const old = session;
    session = null;
    await old?.leave(false);
    patchVoice(idleVoice);
    await joinVoice(socket, channelId, serverId);
    if (session && (muted || deafened)) {
        await run(() => session!.setDeafened(deafened));
        await run(() => session!.setMuted(muted));
    }
}

export function syncModeration(me: Participant | undefined) {
    const serverMuted = !!me?.serverMuted;
    const serverDeafened = !!me?.serverDeafened;
    const current = voice.get();
    if (current.serverMuted === serverMuted && current.serverDeafened === serverDeafened) return;
    // The server already closed the mic, so leave them self-muted once the moderator lets go.
    const muted = current.muted || serverMuted || serverDeafened;
    patchVoice({ serverMuted, serverDeafened, muted });
}

const silenced = () => voice.get().serverMuted || voice.get().serverDeafened;

const flashSilenced = () =>
    flash(voice.get().serverDeafened ? moderation.deafenedHint : moderation.mutedHint, 'error');

export function voiceDisconnected() {
    if (voice.get().status === 'connected') {
        patchVoice({ status: 'reconnecting' });
        logSignal('·', 'socket', 'disconnected, will resume', true);
    }
}

export async function voiceReconnected(socket: PetalSocket) {
    const { status, channelId } = voice.get();
    if (status !== 'reconnecting' || !channelId) return;
    const s = session;
    if (s) {
        try {
            await s.resume(channelId);
            if (session === s) patchVoice({ status: 'connected' });
            return;
        } catch (err) {
            logSignal('·', 'resume', (err as Error).message, true);
        }
    }
    await rejoin(socket);
}

async function rejoin(socket: PetalSocket) {
    const { channelId, serverId, muted, deafened, since } = voice.get();
    if (!channelId) return;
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

const CALL_KEY = 'petal.call';
interface SavedCall {
    channelId: string;
    serverId: string | null;
    muted: boolean;
    deafened: boolean;
    since: number | null;
}

// Session storage, so a reload rejoins the call but a fresh launch or a second tab does not.
function rememberCalls() {
    voice.subscribe(() => {
        const v = voice.get();
        try {
            if (v.status === 'connected' && v.channelId) {
                const call: SavedCall = {
                    channelId: v.channelId,
                    serverId: v.serverId,
                    muted: v.muted,
                    deafened: v.deafened,
                    since: v.since,
                };
                sessionStorage.setItem(CALL_KEY, JSON.stringify(call));
            } else if (v.status === 'idle' || v.status === 'error') {
                sessionStorage.removeItem(CALL_KEY);
            }
        } catch {
            // Without storage a reload simply leaves the call.
        }
    });
}
let remembering = false;

export async function restoreCall(socket: PetalSocket) {
    if (!remembering) {
        remembering = true;
        rememberCalls();
    }
    let saved: SavedCall | null = null;
    try {
        saved = JSON.parse(sessionStorage.getItem(CALL_KEY) ?? 'null') as SavedCall | null;
    } catch {
        saved = null;
    }
    if (!saved || voice.get().status !== 'idle') return;
    await joinVoice(socket, saved.channelId, saved.serverId);
    if (session && saved.since) patchVoice({ since: saved.since });
    if (session && (saved.muted || saved.deafened)) {
        await run(() => session!.setDeafened(saved.deafened));
        await run(() => session!.setMuted(saved.muted));
    }
}

function failureText(err: unknown, device?: 'camera' | 'screen'): string | null {
    if (device && isMediaError(err)) return mediaErrorText(err, device);
    if (err instanceof AckFailure) {
        // The session only signals, so a missing transport or producer means the call fell out of step.
        return err.code === 'NOT_FOUND' || err.code === 'BAD_REQUEST'
            ? errors.call
            : errorMessage(err, errors.call);
    }
    // getDisplayMedia words its own failures ("Cannot satisfy constraints"), so any of them reads the same.
    if (device === 'screen') return errors.screenFailed;
    return isDenied(err) ? null : errorMessage(err, errors.call);
}

// Raw errors go to the inspector log; the person gets a sentence, or nothing for a cancelled pick.
async function run(fn: () => Promise<void>, device?: 'camera' | 'screen') {
    try {
        await fn();
    } catch (err) {
        logSignal('·', device ?? 'call', (err as Error | null)?.message ?? String(err), true);
        const text = failureText(err, device);
        if (text) flash(text, 'error');
    }
}

export const toggleMute = () =>
    run(async () => {
        if (silenced()) return flashSilenced();
        await session?.setMuted(!voice.get().muted);
    });

let talking = false;

export function pushToTalk(held: boolean) {
    if (held === talking || !session || voice.get().status !== 'connected') return;
    if (held && (voice.get().muted || voice.get().deafened || silenced())) return;
    talking = held;
    void run(async () => session?.setPushToTalkIdle(!held));
}

export const setPushToTalk = (on: boolean) =>
    run(async () => {
        talking = false;
        if (session && voice.get().status === 'connected') await session.setPushToTalkIdle(on);
    });

export const toggleDeafen = () =>
    run(async () => {
        if (!session) return;
        if (voice.get().serverDeafened) return flashSilenced();
        const next = !voice.get().deafened;
        await session.setDeafened(next);
        if (!next && voice.get().muted && !silenced()) await session.setMuted(false);
    });

export const toggleCamera = () =>
    run(async () => {
        if (!session) return;
        if (voice.get().local.camera) await session.disableCamera();
        else await session.enableCamera(prefs.get().cameraId);
    }, 'camera');

export const toggleScreen = () =>
    run(async () => {
        if (!session) return;
        if (voice.get().local.screen) await session.stopScreen();
        else await session.startScreen();
    }, 'screen');

export const retryMic = () => run(async () => session?.startMicOrReport(false));

const switchMic = (deviceId: string | null) => run(async () => session?.switchMic(deviceId));

const switchCamera = (deviceId: string | null) =>
    run(async () => {
        if (session && voice.get().local.camera) await session.enableCamera(deviceId);
    }, 'camera');

export const preferWidth = (consumerId: string, width: number) =>
    void session?.setPreferredWidth(consumerId, width);

export const voiceSocket = () => socketRef;
