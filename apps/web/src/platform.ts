import type { Platform } from '@petal/app';

function detectOs(): Platform['os'] {
    const ua = navigator.userAgent;
    if (/Mac/i.test(ua)) return 'mac';
    if (/Win/i.test(ua)) return 'windows';
    if (/Linux/i.test(ua)) return 'linux';
    return 'unknown';
}

export const webPlatform: Platform = {
    kind: 'web',
    serverUrl: import.meta.env.VITE_SERVER_URL ?? '',
    os: detectOs(),
    auth: { mode: 'cookie' },
    router: 'browser',
    openExternal: (url) => window.open(url, '_blank', 'noopener,noreferrer'),
};
