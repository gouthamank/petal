import { app } from 'electron';
import updater from 'electron-updater';

const CHECK_EVERY_MS = 4 * 60 * 60 * 1000;

export function startUpdater(onReady: (version: string) => void): () => void {
    const { autoUpdater } = updater;
    if (!app.isPackaged) return () => {};
    autoUpdater.on('update-downloaded', (info) => onReady(info.version));
    autoUpdater.on('error', (err) => console.error('[updater]', err.message));
    const check = () => void autoUpdater.checkForUpdates().catch(() => {});
    check();
    setInterval(check, CHECK_EVERY_MS).unref();
    return () => autoUpdater.quitAndInstall();
}
