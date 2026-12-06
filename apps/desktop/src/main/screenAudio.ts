import { existsSync } from 'node:fs';
import { join } from 'node:path';
import {
    MessageChannelMain,
    utilityProcess,
    type UtilityProcess,
    type WebContents,
} from 'electron';
import { IPC } from '#desktop/shared';
import { resource } from './resources';
import type { ScreenAudioJob } from './screenAudioWorker';

const addonPath = () => resource('screen-audio.node');
let worker: UtilityProcess | null = null;

// Core Audio process taps arrived in macOS 14.2.
const hasProcessTaps = () => {
    const [major = 0, minor = 0] = process.getSystemVersion().split('.').map(Number);
    return major > 14 || (major === 14 && minor >= 2);
};

export function nativeScreenAudio(): boolean {
    if (process.platform !== 'darwin' || !hasProcessTaps()) return false;
    return existsSync(addonPath());
}

// Every pick gets an answer, with a port of audio frames or without one, so the renderer never waits.
export function answerScreenAudio(target: WebContents, sourceId: string | null): void {
    stopScreenAudio();
    if (!sourceId || !nativeScreenAudio()) return target.postMessage(IPC.screenAudio, null);
    const [kind, id] = sourceId.split(':');
    const job: ScreenAudioJob = {
        addonPath: addonPath(),
        kind: kind === 'screen' ? 'screen' : 'window',
        windowId: Number(id),
        selfPid: process.pid,
    };
    const { port1, port2 } = new MessageChannelMain();
    const child = utilityProcess.fork(join(__dirname, 'screenAudioWorker.js'), [], {
        serviceName: 'Petal Screen Audio',
    });
    worker = child;
    child.on('exit', () => {
        if (worker === child) worker = null;
    });
    child.postMessage(job, [port1]);
    target.postMessage(IPC.screenAudio, null, [port2]);
    target.once('destroyed', stopScreenAudio);
}

export function stopScreenAudio(): void {
    worker?.postMessage('stop');
    worker = null;
}
