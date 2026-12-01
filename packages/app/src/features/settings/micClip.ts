import { SPEAK_OFF, SPEAK_ON } from '#app/voice/levels';

export type ClipPhase = 'listening' | 'recording' | 'playing';

const SILENCE_MS = 900;
const MAX_CLIP_MS = 10_000;
// Speech is only noticed once it is loud enough, so playback starts a little earlier to keep the first syllable.
const LEAD_IN_MS = 300;
const RESTART_MS = 8_000;

export function clipDetector(on: { start(at: number): void; stop(at: number): void }) {
    let recording = false;
    let startedAt = 0;
    let quietSince: number | null = null;
    return {
        feed(level: number, now: number) {
            if (!recording) {
                if (level <= SPEAK_ON) return;
                recording = true;
                startedAt = now;
                quietSince = null;
                on.start(now);
                return;
            }
            if (level < SPEAK_OFF) quietSince ??= now;
            else quietSince = null;
            const silent = quietSince !== null && now - quietSince >= SILENCE_MS;
            if (silent || now - startedAt >= MAX_CLIP_MS) {
                recording = false;
                on.stop(now);
            }
        },
        reset() {
            recording = false;
            quietSince = null;
        },
    };
}

type SinkAudio = HTMLAudioElement & { setSinkId?(id: string): Promise<void> };

// Records the processed mic while you talk and plays the clip back through the chosen speaker.
export function createMicClip(
    track: MediaStreamTrack,
    opts: { sinkId: string | null; onPhase(phase: ClipPhase): void },
) {
    if (typeof MediaRecorder === 'undefined' || typeof AudioContext === 'undefined')
        return { feed: () => {}, stop: () => {} };

    let phase: ClipPhase = 'listening';
    let recorder: MediaRecorder | null = null;
    let chunks: Blob[] = [];
    let recordedFrom = 0;
    let speechAt = 0;
    let stopped = false;
    let playback: { ctx: AudioContext; el: SinkAudio } | null = null;

    const setPhase = (next: ClipPhase) => {
        phase = next;
        opts.onPhase(next);
    };

    const record = () => {
        recorder?.stop();
        chunks = [];
        recorder = new MediaRecorder(new MediaStream([track]));
        recorder.ondataavailable = (e) => chunks.push(e.data);
        recordedFrom = performance.now();
        recorder.start();
    };

    const listen = () => {
        if (stopped) return;
        detector.reset();
        record();
        setPhase('listening');
    };

    const play = async (blob: Blob) => {
        const ctx = new AudioContext();
        const el = new Audio() as SinkAudio;
        playback = { ctx, el };
        try {
            const buffer = await ctx.decodeAudioData(await blob.arrayBuffer());
            if (stopped) return;
            const source = ctx.createBufferSource();
            const out = ctx.createMediaStreamDestination();
            source.buffer = buffer;
            source.connect(out);
            el.srcObject = out.stream;
            if (opts.sinkId && el.setSinkId) await el.setSinkId(opts.sinkId).catch(() => {});
            await el.play();
            await new Promise<void>((resolve) => {
                source.onended = () => resolve();
                source.start(0, Math.max(0, (speechAt - recordedFrom - LEAD_IN_MS) / 1000));
            });
        } catch {
            // A clip that cannot be decoded is skipped; the test keeps listening.
        } finally {
            el.pause();
            void ctx.close();
            playback = null;
            listen();
        }
    };

    const detector = clipDetector({
        start(at) {
            speechAt = at;
            setPhase('recording');
        },
        stop() {
            const current = recorder;
            recorder = null;
            setPhase('playing');
            if (!current) return listen();
            current.onstop = () => void play(new Blob(chunks, { type: current.mimeType }));
            current.stop();
        },
    });

    listen();

    return {
        feed(level: number) {
            if (phase === 'playing') return;
            const now = performance.now();
            if (phase === 'listening' && now - recordedFrom > RESTART_MS) record();
            detector.feed(level, now);
        },
        stop() {
            stopped = true;
            if (recorder) {
                recorder.onstop = null;
                recorder.stop();
            }
            playback?.el.pause();
            void playback?.ctx.close();
        },
    };
}
