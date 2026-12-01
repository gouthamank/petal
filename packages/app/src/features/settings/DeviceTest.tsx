import { useEffect, useRef, useState } from 'react';
import { strings } from '@petal/strings';
import { Button } from '@petal/ui';
import { createDenoisedStream } from '#app/audio/denoiseAudio';
import { prefs } from '#app/lib/prefs';
import { useServices } from '#app/lib/services';
import type { PrivacyPane } from '#app/platform/types';
import { meter } from '#app/voice/levels';
import { cameraConstraints, isDenied, micConstraints } from '#app/voice/session';
import { reloadDevices } from '#app/features/voice/devices';
import { createMicClip, type ClipPhase } from './micClip';

const s = strings.settings.voice.test;

type Failure = { text: string; pane?: PrivacyPane } | null;

const failure = (err: unknown, pane: PrivacyPane): Failure => {
    const name = (err as { name?: string } | null)?.name;
    if (isDenied(err)) return { text: pane === 'camera' ? s.cameraBlocked : s.micBlocked, pane };
    if (name === 'NotFoundError' || name === 'OverconstrainedError') return { text: s.missing };
    return { text: err instanceof Error ? err.message : String(err) };
};

export function DeviceTest() {
    return (
        <div className="flex flex-col gap-4">
            <MicTest />
            <SpeakerTest />
            <CameraTest />
        </div>
    );
}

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

function MicTest() {
    const { micId, speakerId, noiseSuppression } = prefs.use();
    const [on, setOn] = useState(false);
    const [phase, setPhase] = useState<ClipPhase | null>(null);
    const [fallback, setFallback] = useState(false);
    const [error, setError] = useState<Failure>(null);
    const bar = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!on) return;
        let cancelled = false;
        let stop = () => {};
        void (async () => {
            try {
                const stream = await navigator.mediaDevices.getUserMedia({
                    audio: micConstraints(micId, noiseSuppression),
                });
                const raw = stream.getAudioTracks()[0]!;
                const denoised = noiseSuppression
                    ? await createDenoisedStream(raw).catch(async () => {
                          await raw.applyConstraints(micConstraints(micId, false)).catch(() => {});
                          setFallback(true);
                          return null;
                      })
                    : null;
                const processed = denoised?.processedTrack ?? raw;
                const clip = createMicClip(processed, { sinkId: speakerId, onPhase: setPhase });
                const stopMeter = meter(processed, (level) => {
                    if (bar.current) bar.current.style.width = `${Math.round(level * 100)}%`;
                    clip.feed(level);
                });
                stop = () => {
                    stopMeter();
                    clip.stop();
                    denoised?.cleanup();
                    raw.stop();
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
            {on && (
                <div
                    role="meter"
                    aria-label={s.level}
                    className="h-2 w-full max-w-[40ch] overflow-hidden border border-line"
                >
                    <div ref={bar} className="h-full w-0 bg-accent" />
                </div>
            )}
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

function SpeakerTest() {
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

function CameraTest() {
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
