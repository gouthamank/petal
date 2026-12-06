import { createRequire } from 'node:module';
import type { MessagePortMain } from 'electron';

// Runs the native capture in its own process, so a crash there ends only the share's audio.

interface Capture {
    stop(): void;
}

interface Addon {
    windowOwner(windowId: number): number | null;
    Capture: new (
        options: { mode: 'include' | 'exclude'; pid: number },
        onFrames: (samples: Float32Array, rate: number, channels: number) => void,
    ) => Capture;
}

export interface ScreenAudioJob {
    addonPath: string;
    kind: 'screen' | 'window';
    windowId: number;
    selfPid: number;
}

process.parentPort.once('message', (event) => {
    const job = event.data as ScreenAudioJob;
    const port = event.ports[0] as MessagePortMain;
    let capture: Capture | null = null;
    const stop = () => {
        capture?.stop();
        process.exit(0);
    };
    port.on('close', stop);
    port.start();
    process.parentPort.on('message', (message) => {
        if (message.data === 'stop') stop();
    });

    // The page waits for this before it adds an audio track, so a failure leaves a video-only share.
    try {
        const addon = createRequire(import.meta.url)(job.addonPath) as Addon;
        // A screen share hears everything but Petal; a window share hears only the window's app.
        const pid = job.kind === 'screen' ? job.selfPid : addon.windowOwner(job.windowId);
        if (pid !== null)
            capture = new addon.Capture(
                { mode: job.kind === 'screen' ? 'exclude' : 'include', pid },
                (samples, rate, channels) => port.postMessage({ samples, rate, channels }),
            );
    } catch (err) {
        console.error('[screen audio]', err);
    }
    port.postMessage({ ready: capture !== null });
});
