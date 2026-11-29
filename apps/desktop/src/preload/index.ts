import { contextBridge, ipcRenderer } from 'electron';
import { IPC, type PetalBridge } from '../shared';

const osMap: Record<string, PetalBridge['os']> = {
    darwin: 'mac',
    win32: 'windows',
    linux: 'linux',
};

const bridge: PetalBridge = {
    os: osMap[process.platform] ?? 'unknown',
    openExternal: (url) => ipcRenderer.send(IPC.openExternal, url),
};

contextBridge.exposeInMainWorld('petal', bridge);
