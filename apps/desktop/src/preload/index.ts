import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import { IPC, type PetalBridge } from '#desktop/shared';

const osMap: Record<string, PetalBridge['os']> = {
    darwin: 'mac',
    win32: 'windows',
    linux: 'linux',
};

const bridge: PetalBridge = {
    os: osMap[process.platform] ?? 'unknown',
    openExternal: (url) => ipcRenderer.send(IPC.openExternal, url),
    shakeWindow: () => ipcRenderer.send(IPC.shakeWindow),
    secureStore: {
        get: (key) => ipcRenderer.invoke(IPC.secureGet, key),
        set: (key, value) => ipcRenderer.invoke(IPC.secureSet, key, value),
        delete: (key) => ipcRenderer.invoke(IPC.secureDelete, key),
    },
    onDeepLink(listener) {
        const handler = (_event: IpcRendererEvent, url: string) => listener(url);
        ipcRenderer.on(IPC.deepLink, handler);
        ipcRenderer.send(IPC.rendererReady);
        return () => ipcRenderer.removeListener(IPC.deepLink, handler);
    },
};

contextBridge.exposeInMainWorld('petal', bridge);
