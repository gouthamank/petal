import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import { IPC, type PetalBridge, type ScreenPickRequest } from '#desktop/shared';

const osMap: Record<string, PetalBridge['os']> = {
    darwin: 'mac',
    win32: 'windows',
    linux: 'linux',
};

function listen<T>(channel: string, listener: (value: T) => void): () => void {
    const handler = (_event: IpcRendererEvent, value: T) => listener(value);
    ipcRenderer.on(channel, handler);
    return () => ipcRenderer.removeListener(channel, handler);
}

const bridge: PetalBridge = {
    os: osMap[process.platform] ?? 'unknown',
    version: process.argv.find((a) => a.startsWith('--petal-version='))?.slice(16) ?? '',
    openExternal: (url) => ipcRenderer.send(IPC.openExternal, url),
    shakeWindow: () => ipcRenderer.send(IPC.shakeWindow),
    focusWindow: () => ipcRenderer.send(IPC.focusWindow),
    setBadge: (count) => ipcRenderer.send(IPC.setBadge, count),
    openPrivacySettings: (pane) => ipcRenderer.send(IPC.openPrivacy, pane),
    secureStore: {
        get: (key) => ipcRenderer.invoke(IPC.secureGet, key),
        set: (key, value) => ipcRenderer.invoke(IPC.secureSet, key, value),
        delete: (key) => ipcRenderer.invoke(IPC.secureDelete, key),
    },
    onDeepLink(listener) {
        const off = listen(IPC.deepLink, listener);
        ipcRenderer.send(IPC.rendererReady);
        return off;
    },
    onScreenPick(handler) {
        const listener = (_event: IpcRendererEvent, id: string, request: ScreenPickRequest) => {
            void handler(request)
                .catch(() => null)
                .then((pick) => ipcRenderer.send(IPC.screenPicked, id, pick));
        };
        ipcRenderer.on(IPC.screenPick, listener);
        return () => ipcRenderer.removeListener(IPC.screenPick, listener);
    },
    stopScreenAudio: () => ipcRenderer.send(IPC.screenAudioStop),
    setTitleBarColors: (colors) => ipcRenderer.send(IPC.titleBarColors, colors),
    setTrayState: (state) => ipcRenderer.send(IPC.trayState, state),
    onTrayAction: (listener) => listen(IPC.trayAction, listener),
    onIdleChange: (listener) => listen(IPC.idle, listener),
    onMenuAction: (listener) => listen(IPC.menuAction, listener),
    onUpdateReady: (listener) => listen(IPC.updateReady, listener),
    installUpdate: () => ipcRenderer.send(IPC.installUpdate),
    checkForUpdates: () => ipcRenderer.invoke(IPC.checkUpdate),
};

contextBridge.exposeInMainWorld('petal', bridge);

// Ports can't cross the context bridge; posting to the page's window is Electron's way to hand one over.
ipcRenderer.on(IPC.screenAudio, (event) => {
    window.postMessage({ petal: 'screen-audio' }, '*', event.ports);
});
