import type { MediaSource, Participant } from '@petal/protocol';
import { createStore } from '#app/lib/store';

export type VoiceStatus = 'idle' | 'joining' | 'connected' | 'reconnecting' | 'error';

export interface RemoteMedia {
    consumerId: string;
    producerId: string;
    track: MediaStreamTrack;
    paused: boolean;
}

export interface VoiceState {
    status: VoiceStatus;
    channelId: string | null;
    serverId: string | null;
    error: string | null;
    since: number | null;
    muted: boolean;
    // Push to talk with the key up: nothing is sent, but nobody is told you muted.
    pttIdle: boolean;
    deafened: boolean;
    serverMuted: boolean;
    serverDeafened: boolean;
    local: Partial<Record<MediaSource, MediaStreamTrack>>;
    remotes: Record<string, Partial<Record<MediaSource, RemoteMedia>>>;
    speaking: Record<string, number>;
}

export const idleVoice: VoiceState = {
    status: 'idle',
    channelId: null,
    serverId: null,
    error: null,
    since: null,
    muted: false,
    pttIdle: false,
    deafened: false,
    serverMuted: false,
    serverDeafened: false,
    local: {},
    remotes: {},
    speaking: {},
};

export const voice = createStore<VoiceState>(idleVoice);

export const patchVoice = (
    patch: Partial<VoiceState> | ((s: VoiceState) => Partial<VoiceState>),
) => {
    const current = voice.get();
    voice.set({ ...current, ...(typeof patch === 'function' ? patch(current) : patch) });
};

export const participants = createStore<Record<string, Participant[]>>({});

export function setParticipants(channelId: string, list: Participant[]) {
    participants.set({ ...participants.get(), [channelId]: list });
}

export interface LogLine {
    id: number;
    at: number;
    dir: '→' | '←' | '·';
    event: string;
    detail: string;
    error?: boolean;
}

export const signalingLog = createStore<LogLine[]>([]);
let logSeq = 0;

export function logSignal(dir: LogLine['dir'], event: string, detail: unknown = '', error = false) {
    const text = typeof detail === 'string' ? detail : summarize(detail);
    signalingLog.set([
        ...signalingLog.get().slice(-199),
        { id: logSeq++, at: Date.now(), dir, event, detail: text, error },
    ]);
}

function summarize(value: unknown): string {
    if (!value || typeof value !== 'object') return String(value ?? '');
    return Object.entries(value as Record<string, unknown>)
        .map(([k, v]) => {
            if (v && typeof v === 'object') return `${k}: {…}`;
            const s = String(v);
            return `${k}: ${s.length > 14 ? `${s.slice(0, 8)}…` : s}`;
        })
        .join(', ');
}
