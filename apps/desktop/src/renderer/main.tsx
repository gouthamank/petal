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
};

void mount(document.getElementById('root')!, platform);
