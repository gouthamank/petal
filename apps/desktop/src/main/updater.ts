import { app } from 'electron';
import updater from 'electron-updater';
import type { UpdateCheck } from '#desktop/shared';

const CHECK_EVERY_MS = 4 * 60 * 60 * 1000;

export interface Updater {
    install(): void;
    check(): Promise<UpdateCheck>;
}

export function startUpdater(onReady: (version: string) => void): Updater {
    const { autoUpdater } = updater;
    if (!app.isPackaged) return { install: () => {}, check: async () => 'disabled' };
    let ready = false;
    autoUpdater.on('update-downloaded', (info) => {
        ready = true;
        onReady(info.version);
    });
    autoUpdater.on('error', (err) => console.error('[updater]', err.message));
    const check = async (): Promise<UpdateCheck> => {
        if (ready) return 'ready';
        try {
            const result = await autoUpdater.checkForUpdates();
            return result?.isUpdateAvailable ? 'downloading' : 'none';
        } catch {
            return 'error';
        }
    };
    void check();
    setInterval(() => void check(), CHECK_EVERY_MS).unref();
    return { install: () => autoUpdater.quitAndInstall(), check };
}
