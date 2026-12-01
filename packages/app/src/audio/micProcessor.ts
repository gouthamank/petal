export type Suppression = 'off' | 'standard' | 'strong';

export interface MicSettings {
    suppression: Suppression;
    gateAuto: boolean;
    gateThreshold: number;
}

export interface MicLevel {
    level: number;
    open: boolean;
}

export interface MicProcessor {
    track: MediaStreamTrack;
    replaceSource(raw: MediaStreamTrack): void;
    configure(settings: MicSettings): void;
    watch(listener: (level: MicLevel) => void): () => void;
    cleanup(): void;
}

const READY_TIMEOUT_MS = 3000;

// Standard is the browser's own filter; strong is ours, which replaces it rather than stacking.
export const browserSuppression = (suppression: Suppression, processed: boolean) =>
    suppression === 'standard' || (suppression === 'strong' && !processed);

const workletConfig = (s: MicSettings, report: boolean) => ({
    denoise: s.suppression === 'strong',
    auto: s.gateAuto,
    threshold: s.gateThreshold,
    report,
});

export async function createMicProcessor(
    raw: MediaStreamTrack,
    settings: MicSettings,
): Promise<MicProcessor> {
    const ctx = new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' });
    // BASE_URL so it also resolves under file://.
    await ctx.audioWorklet.addModule(`${import.meta.env.BASE_URL}denoise-worklet.js`);

    let source = ctx.createMediaStreamSource(new MediaStream([raw]));
    const node = new AudioWorkletNode(ctx, 'denoise-processor', {
        processorOptions: workletConfig(settings, false),
    });
    if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
    try {
        await new Promise<void>((resolve, reject) => {
            const timer = setTimeout(
                () => reject(new Error('noise filter did not start')),
                READY_TIMEOUT_MS,
            );
            node.port.onmessage = (e: MessageEvent<{ type: string; message?: string }>) => {
                clearTimeout(timer);
                if (e.data.type === 'ready') resolve();
                else reject(new Error(e.data.message ?? 'noise filter failed'));
            };
        });
    } catch (err) {
        node.disconnect();
        void ctx.close();
        throw err;
    }
    const dest = ctx.createMediaStreamDestination();
    source.connect(node).connect(dest);

    let current = settings;
    const listeners = new Set<(level: MicLevel) => void>();
    const send = () =>
        node.port.postMessage({
            type: 'config',
            config: workletConfig(current, listeners.size > 0),
        });
    node.port.onmessage = (e: MessageEvent<{ type: string } & MicLevel>) => {
        if (e.data.type === 'level') listeners.forEach((l) => l(e.data));
    };

    return {
        // Destination streams always have exactly one track.
        track: dest.stream.getAudioTracks()[0]!,
        replaceSource(next) {
            source.disconnect();
            source = ctx.createMediaStreamSource(new MediaStream([next]));
            source.connect(node);
        },
        configure(next) {
            current = next;
            send();
        },
        watch(listener) {
            listeners.add(listener);
            send();
            return () => {
                listeners.delete(listener);
                send();
            };
        },
        cleanup() {
            node.port.postMessage({ type: 'destroy' });
            source.disconnect();
            node.disconnect();
            void ctx.close();
        },
    };
}
