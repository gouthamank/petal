import { BrowserWindow, powerMonitor } from 'electron';
import { IPC } from '#desktop/shared';

const IDLE_AFTER_S = 300;
const POLL_MS = 15_000;

export function watchSystemIdle(): void {
    let idle = false;
    const update = (next: boolean) => {
        if (next === idle) return;
        idle = next;
        for (const win of BrowserWindow.getAllWindows()) win.webContents.send(IPC.idle, idle);
    };
    const poll = () => {
        const state = powerMonitor.getSystemIdleState(IDLE_AFTER_S);
        update(state === 'idle' || state === 'locked');
    };
    setInterval(poll, POLL_MS).unref();
    powerMonitor.on('lock-screen', () => update(true));
    powerMonitor.on('suspend', () => update(true));
    powerMonitor.on('unlock-screen', poll);
    powerMonitor.on('resume', poll);
}
