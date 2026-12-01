import { voice } from './store';

// Fast attack, slow release, like a hardware VU meter.
const ATTACK = 0.55;
const RELEASE = 0.08;
const FLOOR_DB = -60;
const RANGE_DB = 48;
const SERVER_FLOOR_DB = -70;

type Listener = (level: number) => void;

interface Probe {
    track: MediaStreamTrack;
    analyser: AnalyserNode;
    source: MediaStreamAudioSourceNode;
    buffer: Float32Array<ArrayBuffer>;
}

const listeners = new Map<string, Set<Listener>>();
const smoothed = new Map<string, number>();
const probes = new Map<string, Probe>();
const selves = new Set<string>();
let context: AudioContext | null = null;
let frame = 0;
let unsubscribe: (() => void) | null = null;

const clamp = (n: number) => Math.min(1, Math.max(0, n));

function tracksByUser(): Map<string, MediaStreamTrack> {
    const v = voice.get();
    const out = new Map<string, MediaStreamTrack>();
    if (v.status !== 'connected') return out;
    if (v.local.mic && !v.pttIdle) for (const id of selves) out.set(id, v.local.mic);
    for (const [userId, media] of Object.entries(v.remotes)) {
        if (media.mic) out.set(userId, media.mic.track);
    }
    return out;
}

function syncProbes() {
    if (typeof AudioContext === 'undefined') return;
    const wanted = tracksByUser();
    for (const [userId, probe] of probes) {
        if (wanted.get(userId) !== probe.track) {
            probe.source.disconnect();
            probes.delete(userId);
        }
    }
    for (const [userId, track] of wanted) {
        if (probes.has(userId) || !listeners.has(userId)) continue;
        probes.set(userId, createProbe(track));
    }
}

function createProbe(track: MediaStreamTrack): Probe {
    context ??= new AudioContext();
    const source = context.createMediaStreamSource(new MediaStream([track]));
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    source.connect(analyser);
    return {
        track,
        analyser,
        source,
        buffer: new Float32Array(analyser.fftSize) as Float32Array<ArrayBuffer>,
    };
}

export function smooth(prev: number, goal: number): number {
    const next = prev + (goal - prev) * (goal > prev ? ATTACK : RELEASE);
    return next < 0.002 ? 0 : next;
}

function measure(probe: Probe): number {
    probe.analyser.getFloatTimeDomainData(probe.buffer);
    let sum = 0;
    for (const x of probe.buffer) sum += x * x;
    const rms = Math.sqrt(sum / probe.buffer.length);
    const db = rms > 0 ? 20 * Math.log10(rms) : -Infinity;
    return clamp((db - FLOOR_DB) / RANGE_DB);
}

function target(userId: string): number {
    const probe = probes.get(userId);
    if (probe) return measure(probe);
    const db = voice.get().speaking[userId];
    return db === undefined ? 0 : clamp((db - SERVER_FLOOR_DB) / 50);
}

function tick() {
    for (const [userId, set] of listeners) {
        const goal = target(userId);
        const level = smooth(smoothed.get(userId) ?? 0, goal);
        smoothed.set(userId, level);
        for (const listener of set) listener(level);
    }
    frame = requestAnimationFrame(tick);
}

export function watchLevel(userId: string, listener: Listener, self = false): () => void {
    if (self) selves.add(userId);
    const set = listeners.get(userId) ?? new Set<Listener>();
    set.add(listener);
    listeners.set(userId, set);
    unsubscribe ??= voice.subscribe(syncProbes);
    syncProbes();
    if (!frame && typeof requestAnimationFrame !== 'undefined') frame = requestAnimationFrame(tick);
    return () => {
        set.delete(listener);
        if (set.size) return;
        listeners.delete(userId);
        selves.delete(userId);
        smoothed.delete(userId);
        probes.get(userId)?.source.disconnect();
        probes.delete(userId);
        if (listeners.size) return;
        cancelAnimationFrame(frame);
        frame = 0;
        unsubscribe?.();
        unsubscribe = null;
    };
}

export function meter(track: MediaStreamTrack, listener: Listener): () => void {
    if (typeof AudioContext === 'undefined') return () => {};
    const probe = createProbe(track);
    let level = 0;
    let raf = 0;
    const loop = () => {
        level = smooth(level, measure(probe));
        listener(level);
        raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
        cancelAnimationFrame(raf);
        probe.source.disconnect();
    };
}

// Hysteresis keeps the highlight from flickering between words.
export const SPEAK_ON = 0.12;
export const SPEAK_OFF = 0.04;

export function watchSpeaking(
    userId: string,
    listener: (speaking: boolean) => void,
    self = false,
): () => void {
    let speaking = false;
    listener(false);
    return watchLevel(
        userId,
        (level) => {
            const next = speaking ? level > SPEAK_OFF : level > SPEAK_ON;
            if (next !== speaking) {
                speaking = next;
                listener(next);
            }
        },
        self,
    );
}
