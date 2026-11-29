import { app, BrowserWindow, ipcMain, shell } from 'electron';
import { join, resolve } from 'node:path';
import { DEEP_LINK_SCHEME, IPC } from '../shared';
import { secureDelete, secureGet, secureSet } from './secure-store';

app.setName('Petal');
app.setPath('userData', join(app.getPath('appData'), 'Petal'));

let mainWindow: BrowserWindow | null = null;
let rendererReady = false;
const pendingLinks: string[] = [];

const isExternal = (url: unknown): url is string =>
    typeof url === 'string' && /^https?:\/\//.test(url);

function deliverDeepLink(url: string): void {
    if (!url.startsWith(`${DEEP_LINK_SCHEME}://`)) return;
    if (mainWindow && rendererReady) {
        mainWindow.webContents.send(IPC.deepLink, url);
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.focus();
    } else {
        pendingLinks.push(url);
    }
}

function createWindow(): void {
    rendererReady = false;
    mainWindow = new BrowserWindow({
        width: 1280,
        height: 820,
        minWidth: 900,
        minHeight: 600,
        show: false,
        titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
        webPreferences: {
            preload: join(__dirname, '../preload/index.cjs'),
            contextIsolation: true,
            sandbox: true,
            nodeIntegration: false,
        },
    });

    mainWindow.once('ready-to-show', () => mainWindow?.show());
    mainWindow.on('closed', () => (mainWindow = null));
    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
        if (isExternal(url)) void shell.openExternal(url);
        return { action: 'deny' };
    });

    const devUrl = process.env.ELECTRON_RENDERER_URL;
    if (devUrl) void mainWindow.loadURL(devUrl);
    else void mainWindow.loadFile(join(__dirname, '../renderer/index.html'));
}

if (!app.requestSingleInstanceLock()) {
    app.quit();
} else {
    // In dev the protocol must point at electron plus the app path, not the bare binary.
    if (process.defaultApp && process.argv[1]) {
        app.setAsDefaultProtocolClient(DEEP_LINK_SCHEME, process.execPath, [
            resolve(process.argv[1]),
        ]);
    } else {
        app.setAsDefaultProtocolClient(DEEP_LINK_SCHEME);
    }

    app.on('open-url', (event, url) => {
        event.preventDefault();
        deliverDeepLink(url);
    });
    app.on('second-instance', (_event, argv) => {
        const url = argv.find((arg) => arg.startsWith(`${DEEP_LINK_SCHEME}://`));
        if (url) deliverDeepLink(url);
        else mainWindow?.focus();
    });

    ipcMain.on(IPC.openExternal, (_event, url: unknown) => {
        if (isExternal(url)) void shell.openExternal(url);
    });
    ipcMain.on(IPC.shakeWindow, (event) => {
        const win = BrowserWindow.fromWebContents(event.sender);
        if (!win || win.isMaximized() || win.isFullScreen()) return;
        const [x, y] = win.getPosition() as [number, number];
        const offsets = [-12, 10, -8, 6, -4, 2, 0];
        offsets.forEach((dx, i) => {
            const dy = dx === 0 ? 0 : i % 2 ? 2 : -2;
            setTimeout(() => win.setPosition(x + dx, y + dy), i * 45);
        });
    });
    ipcMain.handle(IPC.secureGet, (_event, key: string) => secureGet(key));
    ipcMain.handle(IPC.secureSet, (_event, key: string, value: string) => secureSet(key, value));
    ipcMain.handle(IPC.secureDelete, (_event, key: string) => secureDelete(key));
    ipcMain.on(IPC.rendererReady, () => {
        rendererReady = true;
        for (const url of pendingLinks.splice(0)) deliverDeepLink(url);
    });

    void app.whenReady().then(() => {
        createWindow();
        const initial = process.argv.find((arg) => arg.startsWith(`${DEEP_LINK_SCHEME}://`));
        if (initial) deliverDeepLink(initial);
        app.on('activate', () => {
            if (BrowserWindow.getAllWindows().length === 0) createWindow();
        });
    });

    app.on('window-all-closed', () => {
        if (process.platform !== 'darwin') app.quit();
    });
}
