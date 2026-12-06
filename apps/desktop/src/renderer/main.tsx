import { mount, type Platform } from '@petal/app';
import '@petal/app/styles.css';

// The main process answers every screen pick once, with a port of audio frames or without one.
let answer: MessagePort | null | undefined;
let waiting: ((port: MessagePort | null) => void) | null = null;
window.addEventListener('message', (event) => {
    if (event.source !== window || event.data?.petal !== 'screen-audio') return;
    const port = event.ports[0] ?? null;
    if (waiting) {
        waiting(port);
        waiting = null;
    } else answer = port;
});
const takeScreenAudio = () =>
    new Promise<MessagePort | null>((resolve) => {
        if (answer !== undefined) {
            resolve(answer);
            answer = undefined;
            return;
        }
        waiting = resolve;
        // Older main processes never answer; don't hold the share up for them.
        setTimeout(() => {
            if (waiting === resolve) {
                waiting = null;
                resolve(null);
            }
        }, 2000);
    });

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
    screenAudio: { take: takeScreenAudio, stop: () => window.petal.stopScreenAudio() },
    setTitleBarColors: (colors) => window.petal.setTitleBarColors(colors),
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
