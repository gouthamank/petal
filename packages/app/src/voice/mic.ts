import { strings } from '@petal/strings';
import {
    browserSuppression,
    createMicProcessor,
    type MicProcessor,
    type MicSettings,
} from '#app/audio/micProcessor';
import { logSignal } from './store';

// Every Opus producer on a transport shares one payload type, so their fmtp params must match.
export const OPUS_OPTIONS = { opusStereo: false, opusDtx: true, opusFec: true };

const errors = strings.voice.errors;
export const MIC_BLOCKED = errors.micBlocked;
export const MIC_UNAVAILABLE = errors.micUnavailable;
// Everything but a block can be retried once the device is free or plugged in.
export const MIC_RETRYABLE = new Set<string>([errors.micMissing, errors.micBusy, MIC_UNAVAILABLE]);
export const MIC_RETRY_MS = 1500;

export const micConstraints = (
    deviceId: string | null | undefined,
    noiseSuppression: boolean,
): MediaTrackConstraints => ({
    deviceId: deviceId ? { exact: deviceId } : undefined,
    echoCancellation: true,
    autoGainControl: true,
    noiseSuppression,
});

export const isDenied = (err: unknown) =>
    (err as { name?: string } | null)?.name === 'NotAllowedError';

const MEDIA_ERRORS = new Set([
    'NotAllowedError',
    'NotFoundError',
    'NotReadableError',
    'OverconstrainedError',
    'SecurityError',
    'AbortError',
]);
export const isMediaError = (err: unknown) =>
    MEDIA_ERRORS.has((err as { name?: string } | null)?.name ?? '');

// What a failed getUserMedia or getDisplayMedia means for the person; null when they cancelled a share.
export function mediaErrorText(err: unknown, device: 'mic' | 'camera' | 'screen'): string | null {
    const name = (err as { name?: string } | null)?.name;
    if (device === 'screen')
        return isDenied(err) || name === 'AbortError' ? null : errors.screenFailed;
    const mic = device === 'mic';
    if (isDenied(err)) return mic ? MIC_BLOCKED : errors.cameraBlocked;
    if (name === 'NotFoundError' || name === 'OverconstrainedError')
        return mic ? errors.micMissing : errors.cameraMissing;
    if (name === 'NotReadableError') return mic ? errors.micBusy : errors.cameraBusy;
    return mic ? MIC_UNAVAILABLE : errors.cameraFailed;
}

// The raw mic and the noise-suppression processor in front of it, reused across device switches.
export class MicSource {
    private processor?: MicProcessor;
    private processorFailed = false;
    private raw?: MediaStreamTrack;

    constructor(
        private readonly getUserMedia: (c: MediaStreamConstraints) => Promise<MediaStream>,
        private readonly settings: () => MicSettings | undefined,
    ) {}

    async open(deviceId?: string | null): Promise<MediaStreamTrack> {
        const mic = this.settings();
        const stream = await this.getUserMedia({
            audio: micConstraints(
                deviceId,
                !!mic && browserSuppression(mic.suppression, !this.processorFailed),
            ),
        });
        const raw = stream.getAudioTracks()[0]!;
        this.raw?.stop();
        this.raw = raw;
        if (!mic || this.processorFailed) return raw;
        if (this.processor) {
            this.processor.replaceSource(raw);
            return this.processor.track;
        }
        try {
            this.processor = await createMicProcessor(raw, mic);
            logSignal('·', 'mic', `processing on (${mic.suppression})`);
            return this.processor.track;
        } catch (err) {
            logSignal('·', 'mic', `processing unavailable: ${(err as Error).message}`, true);
            this.processorFailed = true;
            if (browserSuppression(mic.suppression, false))
                await raw.applyConstraints(micConstraints(deviceId, true)).catch(() => {});
            return raw;
        }
    }

    // True when the change needs the mic reopened: browsers ignore a suppression change on a live track.
    configure(prev: MicSettings | undefined, next: MicSettings): boolean {
        this.processor?.configure(next);
        const ok = !this.processorFailed;
        return (
            !!prev &&
            browserSuppression(prev.suppression, ok) !== browserSuppression(next.suppression, ok)
        );
    }

    stopRaw() {
        this.raw?.stop();
    }

    close() {
        this.raw?.stop();
        this.processor?.cleanup();
    }
}
