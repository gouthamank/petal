import { useEffect, useRef, useState } from 'react';
import { strings } from '@petal/strings';
import { Button, Check, cn } from '@petal/ui';
import { browserSuppression, createMicProcessor, type MicProcessor } from '#app/audio/micProcessor';
import { micSettings, prefs, updatePrefs } from '#app/lib/prefs';
import { createStore } from '#app/lib/store';
import { useServices } from '#app/lib/services';
import type { PrivacyPane } from '#app/platform/types';
import { meter, smooth } from '#app/voice/levels';
import { isDenied, mediaErrorText, micConstraints } from '#app/voice/mic';
import { cameraConstraints } from '#app/voice/session';
import { reloadDevices } from '#app/features/voice/devices';
import { createMicClip, type ClipPhase } from './micClip';

const v = strings.settings.voice;
const s = v.test;

interface Reading {
    level: number;
    open: boolean;
}

// The sensitivity meter sits in another section, so the mic test hands it readings outside React.
const readings = new Set<(r: Reading) => void>();
const testState = createStore({ playing: false });

type Failure = { text: string; pane?: PrivacyPane } | null;

const failure = (err: unknown, pane: PrivacyPane): Failure => {
    const name = (err as { name?: string } | null)?.name;
    if (isDenied(err)) return { text: pane === 'camera' ? s.cameraBlocked : s.micBlocked, pane };
    if (name === 'NotFoundError' || name === 'OverconstrainedError') return { text: s.missing };
    return { text: mediaErrorText(err, pane === 'camera' ? 'camera' : 'mic')! };
};

function Problem({ failure }: { failure: Failure }) {
    const { platform } = useServices();
    if (!failure) return null;
    return (
        <p className="text-warn">
            {failure.text}
            {failure.pane && platform.openPrivacySettings && (
                <Button
                    variant="ghost"
                    onClick={() => platform.openPrivacySettings?.(failure.pane!)}
                >
                    {s.openSettings}
                </Button>
            )}
        </p>
    );
}

export function MicTest() {
    const { micId, speakerId, noiseSuppression, gateAuto, gateThreshold } = prefs.use();
    const [on, setOn] = useState(false);
    const [phase, setPhase] = useState<ClipPhase | null>(null);
    const [fallback, setFallback] = useState(false);
    const [error, setError] = useState<Failure>(null);
    const processor = useRef<MicProcessor | null>(null);
    const playing = useRef(false);
    playing.current = phase === 'playing';

    useEffect(() => {
        testState.set({ playing: phase === 'playing' });
    }, [phase]);
    useEffect(() => () => testState.set({ playing: false }), []);

    useEffect(() => {
        processor.current?.configure(micSettings(prefs.get()));
    }, [gateAuto, gateThreshold]);

    useEffect(() => {
        if (!on) return;
        let cancelled = false;
        let stop = () => {};
        void (async () => {
            try {
                const stream = await navigator.mediaDevices.getUserMedia({
                    audio: micConstraints(micId, browserSuppression(noiseSuppression, true)),
                });
                const raw = stream.getAudioTracks()[0]!;
                const proc = await createMicProcessor(raw, micSettings(prefs.get())).catch(
                    async () => {
                        if (browserSuppression(noiseSuppression, false))
                            await raw.applyConstraints(micConstraints(micId, true)).catch(() => {});
                        if (noiseSuppression === 'strong') setFallback(true);
                        return null;
                    },
                );
                processor.current = proc;
                const track = proc?.track ?? raw;
                const clip = createMicClip(track, { sinkId: speakerId, onPhase: setPhase });
                let latest = { level: 0, open: true };
                const unwatch = proc
                    ? proc.watch((l) => (latest = l))
                    : meter(raw, (level) => (latest = { level, open: true }));
                let level = 0;
                let raf = 0;
                const loop = () => {
                    level = smooth(level, playing.current ? 0 : latest.level);
                    readings.forEach((r) => r({ level, open: latest.open }));
                    clip.feed(latest.open ? level : 0);
                    raf = requestAnimationFrame(loop);
                };
                if (typeof requestAnimationFrame !== 'undefined') raf = requestAnimationFrame(loop);
                stop = () => {
                    cancelAnimationFrame(raf);
                    unwatch();
                    clip.stop();
                    proc?.cleanup();
                    processor.current = null;
                    raw.stop();
                    readings.forEach((r) => r({ level: 0, open: false }));
                };
                if (cancelled) return stop();
                setError(null);
                reloadDevices();
            } catch (err) {
                if (cancelled) return;
                setError(failure(err, 'microphone'));
                setOn(false);
            }
        })();
        return () => {
            cancelled = true;
            stop();
            setPhase(null);
            setFallback(false);
        };
    }, [on, micId, noiseSuppression, speakerId]);

    return (
        <div className="flex flex-col gap-2">
            <div>
                <Button onClick={() => setOn(!on)}>{on ? s.stopMicrophone : s.microphone}</Button>
            </div>
            {phase && (
                <p className={phase === 'listening' ? 'text-dim' : 'text-fg'} role="status">
                    {s.clip[phase]}
                </p>
            )}
            {fallback && <p className="text-warn">{s.suppressionFallback}</p>}
            <Problem failure={error} />
        </div>
    );
}

export function Sensitivity() {
    const { gateAuto, gateThreshold } = prefs.use();
    const { playing } = testState.use();
    const bar = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const paint = ({ level, open }: Reading) => {
            const el = bar.current;
            if (!el) return;
            el.style.width = `${Math.round(level * 100)}%`;
            el.parentElement?.setAttribute('aria-valuenow', String(Math.round(level * 100)));
            el.classList.toggle('bg-accent', open);
            el.classList.toggle('bg-dim', !open);
        };
        readings.add(paint);
        return () => void readings.delete(paint);
    }, []);

    return (
        <div className="flex flex-col gap-2">
            <Check checked={gateAuto} onChange={(auto) => updatePrefs({ gateAuto: auto })}>
                {v.sensitivityAuto}
            </Check>
            <div
                className={cn(
                    'relative h-3 w-full max-w-[40ch] border border-line has-[:focus-visible]:border-accent',
                    playing && 'opacity-50',
                )}
            >
                <div
                    role="meter"
                    aria-label={s.level}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={0}
                    className="h-full overflow-hidden"
                >
                    <div ref={bar} className="h-full w-0 bg-dim" />
                </div>
                {!gateAuto && (
                    <>
                        <div
                            aria-hidden
                            className="pointer-events-none absolute -inset-y-px w-px bg-fg"
                            style={{ left: `${gateThreshold * 100}%` }}
                        />
                        <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.01}
                            value={gateThreshold}
                            disabled={playing}
                            aria-label={v.threshold}
                            onChange={(e) => updatePrefs({ gateThreshold: Number(e.target.value) })}
                            className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0 disabled:cursor-default"
                        />
                    </>
                )}
            </div>
        </div>
    );
}

export function SpeakerTest() {
    const { speakerId } = prefs.use();
    const [playing, setPlaying] = useState(false);

    const play = async () => {
        if (typeof AudioContext === 'undefined') return;
        setPlaying(true);
        const ctx = new AudioContext();
        const out = ctx.createMediaStreamDestination();
        const gain = ctx.createGain();
        gain.connect(out);
        gain.gain.value = 0;
        [660, 880].forEach((freq, i) => {
            const start = ctx.currentTime + 0.05 + i * 0.35;
            const osc = ctx.createOscillator();
            osc.frequency.value = freq;
            osc.connect(gain);
            gain.gain.setValueAtTime(0, start);
            gain.gain.linearRampToValueAtTime(0.25, start + 0.02);
            gain.gain.linearRampToValueAtTime(0, start + 0.3);
            osc.start(start);
            osc.stop(start + 0.3);
        });
        const el = new Audio() as HTMLAudioElement & { setSinkId?(id: string): Promise<void> };
        el.srcObject = out.stream;
        if (speakerId && el.setSinkId) await el.setSinkId(speakerId).catch(() => {});
        await el.play().catch(() => {});
        setTimeout(() => {
            el.pause();
            void ctx.close();
            setPlaying(false);
        }, 900);
    };

    return (
        <div>
            <Button disabled={playing} onClick={() => void play()}>
                {s.speaker}
            </Button>
        </div>
    );
}

export function CameraTest() {
    const { cameraId } = prefs.use();
    const [on, setOn] = useState(false);
    const [error, setError] = useState<Failure>(null);
    const video = useRef<HTMLVideoElement>(null);

    useEffect(() => {
        if (!on) return;
        let cancelled = false;
        let stream: MediaStream | null = null;
        void navigator.mediaDevices
            .getUserMedia({ video: cameraConstraints(cameraId) })
            .then((media) => {
                stream = media;
                if (cancelled) return media.getTracks().forEach((t) => t.stop());
                setError(null);
                if (video.current) video.current.srcObject = media;
                reloadDevices();
            })
            .catch((err: unknown) => {
                if (cancelled) return;
                setError(failure(err, 'camera'));
                setOn(false);
            });
        return () => {
            cancelled = true;
            stream?.getTracks().forEach((t) => t.stop());
        };
    }, [on, cameraId]);

    return (
        <div className="flex flex-col gap-2">
            <div>
                <Button onClick={() => setOn(!on)}>{on ? s.stopCamera : s.camera}</Button>
            </div>
            {on && (
                <video
                    ref={video}
                    autoPlay
                    muted
                    playsInline
                    className="aspect-video w-full max-w-[40ch] -scale-x-100 border border-line bg-bg-2 object-cover"
                />
            )}
            <Problem failure={error} />
        </div>
    );
}
