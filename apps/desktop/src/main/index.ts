import { app, BrowserWindow, ipcMain, nativeImage, nativeTheme, session, shell } from 'electron';
import { join, resolve } from 'node:path';
import { strings } from '@petal/strings';
import { DEEP_LINK_SCHEME, IPC, type PrivacyPane, type TrayState } from '#desktop/shared';
import { watchSystemIdle } from './idle';
import { installPermissions, openPrivacySettings } from './permissions';
import { appUrl, registerAppScheme, serveRenderer } from './protocol';
import { installCrashLog } from './crashlog';
import { installMenu } from './menu';
import { installScreenPicker } from './screen';
import { devIcon, resource } from './resources';
import { secureDelete, secureGet, secureSet } from './secure-store';
import { createTray } from './tray';
import { startUpdater, type Updater } from './updater';

const TITLE_BAR_HEIGHT = 32;

app.setName('Petal');
// Dev only: a profile suffix gives a second instance its own session, so two users can be tested side by side.
const profile = process.env.PETAL_PROFILE ? `-${process.env.PETAL_PROFILE}` : '';
app.setPath('userData', join(app.getPath('appData'), `Petal${profile}`));
installCrashLog();
registerAppScheme();

let mainWindow: BrowserWindow | null = null;
let rendererReady = false;
let quitting = false;
let updates: Updater | null = null;
const pendingLinks: string[] = [];

const isExternal = (url: unknown): url is string =>
    typeof url === 'string' && /^https?:\/\//.test(url);

function showWindow(): void {
    if (!mainWindow) return createWindow();
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
}

function deliverDeepLink(url: string): void {
    if (!url.startsWith(`${DEEP_LINK_SCHEME}://`)) return;
    if (mainWindow && rendererReady) {
        mainWindow.webContents.send(IPC.deepLink, url);
        showWindow();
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
        // The overlay exposes the real title bar geometry to CSS (env(titlebar-area-*)), so the app draws
        // its own bar. Windows draws the caption buttons itself, in colours the renderer keeps in step
        // with the theme; these are the ink and paper defaults until it does.
        ...(process.platform === 'darwin'
            ? { titleBarStyle: 'hidden' as const, titleBarOverlay: true }
            : process.platform === 'win32'
              ? {
                    titleBarStyle: 'hidden' as const,
                    titleBarOverlay: nativeTheme.shouldUseDarkColors
                        ? { color: '#0e0f13', symbolColor: '#d9d9df', height: TITLE_BAR_HEIGHT }
                        : { color: '#fbfaf6', symbolColor: '#23222a', height: TITLE_BAR_HEIGHT },
                }
              : {}),
        webPreferences: {
            preload: join(__dirname, '../preload/index.cjs'),
            contextIsolation: true,
            sandbox: true,
            devTools: !app.isPackaged,
            nodeIntegration: false,
            additionalArguments: [`--petal-version=${app.getVersion()}`],
        },
    });

    // Windows and Linux keep the menu for its shortcuts but never show the bar.
    if (process.platform !== 'darwin') mainWindow.setMenuBarVisibility(false);
    mainWindow.once('ready-to-show', () => mainWindow?.show());
    // Closing hides to the tray so calls and notifications keep running.
    mainWindow.on('close', (event) => {
        if (quitting) return;
        event.preventDefault();
        mainWindow?.hide();
    });
    mainWindow.on('closed', () => (mainWindow = null));
    mainWindow.webContents.setWindowOpenHandler(({ url, frameName }) => {
        if (url === 'about:blank' && frameName === 'petal-inspector') {
            return {
                action: 'allow',
                overrideBrowserWindowOptions: {
                    webPreferences: { devTools: !app.isPackaged },
                    width: 560,
                    height: 780,
                    minWidth: 420,
                    minHeight: 400,
                    title: strings.desktop.inspectorTitle,
                    autoHideMenuBar: true,
                    backgroundColor: '#16141a',
                },
            };
        }
        if (isExternal(url)) void shell.openExternal(url);
        return { action: 'deny' };
    });

    const devUrl = process.env.ELECTRON_RENDERER_URL;
    void mainWindow.loadURL(devUrl ?? appUrl);
}

function setBadge(count: number): void {
    if (process.platform === 'win32') {
        mainWindow?.setOverlayIcon(
            count ? nativeImage.createFromPath(resource('badge.png')) : null,
            count ? `${count} unread` : '',
        );
        if (count && !mainWindow?.isFocused()) mainWindow?.flashFrame(true);
    } else {
        app.setBadgeCount(count);
    }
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
        else showWindow();
    });
    app.on('before-quit', () => (quitting = true));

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
    ipcMain.on(IPC.focusWindow, showWindow);
    ipcMain.on(IPC.titleBarColors, (event, colors: { background: string; symbols: string }) => {
        if (process.platform !== 'win32') return;
        BrowserWindow.fromWebContents(event.sender)?.setTitleBarOverlay({
            color: colors.background,
            symbolColor: colors.symbols,
        });
    });
    ipcMain.on(IPC.setBadge, (_event, count: unknown) =>
        setBadge(typeof count === 'number' && count > 0 ? Math.floor(count) : 0),
    );
    ipcMain.on(IPC.openPrivacy, (_event, pane: PrivacyPane) => openPrivacySettings(pane));
    ipcMain.on(IPC.installUpdate, () => {
        quitting = true;
        updates?.install();
    });
    ipcMain.handle(IPC.checkUpdate, () => updates?.check() ?? 'disabled');
    ipcMain.handle(IPC.secureGet, (_event, key: string) => secureGet(key));
    ipcMain.handle(IPC.secureSet, (_event, key: string, value: string) => secureSet(key, value));
    ipcMain.handle(IPC.secureDelete, (_event, key: string) => secureDelete(key));
    ipcMain.on(IPC.rendererReady, () => {
        rendererReady = true;
        for (const url of pendingLinks.splice(0)) deliverDeepLink(url);
    });

    void app.whenReady().then(() => {
        if (!app.isPackaged) app.dock?.setIcon(nativeImage.createFromPath(devIcon()));
        serveRenderer(join(__dirname, '../renderer'));
        installPermissions(session.defaultSession);
        installScreenPicker(session.defaultSession, () => mainWindow?.webContents);
        installMenu((action) => {
            showWindow();
            mainWindow?.webContents.send(IPC.menuAction, action);
        });
        watchSystemIdle();
        const tray = createTray({
            show: showWindow,
            action: (action) => {
                showWindow();
                mainWindow?.webContents.send(IPC.trayAction, action);
            },
        });
        ipcMain.on(IPC.trayState, (_event, state: TrayState) => tray.setState(state));
        updates = startUpdater((version) => mainWindow?.webContents.send(IPC.updateReady, version));

        createWindow();
        const initial = process.argv.find((arg) => arg.startsWith(`${DEEP_LINK_SCHEME}://`));
        if (initial) deliverDeepLink(initial);
        app.on('activate', showWindow);
    });

    app.on('window-all-closed', () => {
        if (process.platform !== 'darwin') app.quit();
    });
}
