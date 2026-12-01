import { mount, type Platform } from '@petal/app';
import '@petal/app/styles.css';

const platform: Platform = {
    kind: 'desktop',
    serverUrl: import.meta.env.VITE_SERVER_URL ?? 'http://localhost:3000',
    os: window.petal.os,
    auth: { mode: 'bearer', store: window.petal.secureStore },
    router: 'hash',
    openExternal: (url) => window.petal.openExternal(url),
    shakeWindow: () => window.petal.shakeWindow(),
    onDeepLink: (listener) => window.petal.onDeepLink(listener),
    version: window.petal.version,
    focusWindow: () => window.petal.focusWindow(),
    setBadge: (count) => window.petal.setBadge(count),
    openPrivacySettings: (pane) => window.petal.openPrivacySettings(pane),
    onScreenPick: (handler) => window.petal.onScreenPick(handler),
    tray: {
        setState: (state) => window.petal.setTrayState(state),
        onAction: (listener) => window.petal.onTrayAction(listener),
    },
    onIdleChange: (listener) => window.petal.onIdleChange(listener),
    onMenuAction: (listener) => window.petal.onMenuAction(listener),
    updates: {
        onReady: (listener) => window.petal.onUpdateReady(listener),
        install: () => window.petal.installUpdate(),
        check: () => window.petal.checkForUpdates(),
    },
};

void mount(document.getElementById('root')!, platform);
