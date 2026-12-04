import { PROTOCOL, PROTOCOL_HEADER, type ClientErrorInput } from '@petal/protocol';
import type { Platform } from '#app/platform/types';
import { ApiError } from './api';
import type { TokenStore } from './tokens';

const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 5;

let target: { platform: Platform; tokens: TokenStore } | null = null;
const lastSent = new Map<string, number>();
let recent: number[] = [];

export function installReporter(platform: Platform, tokens: TokenStore) {
    target = { platform, tokens };
    window.addEventListener('error', (e) => reportError(e.error ?? e.message, 'window'));
    window.addEventListener('unhandledrejection', (e) => reportError(e.reason, 'rejection'));
}

// Best effort: never throws, sends each message once a minute and at most five a minute in all.
export function reportError(err: unknown, source: ClientErrorInput['source']) {
    if (!target) return;
    // Being offline or out of date isn't a bug, and both have their own screens.
    if (err instanceof ApiError && (err.code === 'NETWORK' || err.code === 'UPGRADE_REQUIRED'))
        return;
    const message = (err instanceof Error ? err.message : String(err)) || 'Unknown error';
    const now = Date.now();
    if (now - (lastSent.get(message) ?? -Infinity) < WINDOW_MS) return;
    recent = recent.filter((t) => now - t < WINDOW_MS);
    if (recent.length >= MAX_PER_WINDOW) return;
    lastSent.set(message, now);
    recent.push(now);

    const { platform, tokens } = target;
    const body: ClientErrorInput = {
        message: message.slice(0, 2048),
        stack: err instanceof Error ? err.stack?.slice(0, 8192) : undefined,
        source,
        url: location.href.slice(0, 2048),
        appVersion: platform.version ?? 'web',
        protocol: PROTOCOL,
        platform: `${platform.kind}-${platform.os}`,
    };
    const headers = new Headers({
        'content-type': 'application/json',
        [PROTOCOL_HEADER]: String(PROTOCOL),
    });
    const token = tokens.get();
    if (token) headers.set('authorization', `Bearer ${token}`);
    try {
        // keepalive lets the report finish even when the crash is followed by a reload.
        void fetch(`${platform.serverUrl}/api/client-errors`, {
            method: 'POST',
            headers,
            body: JSON.stringify(body),
            keepalive: true,
            credentials: platform.auth.mode === 'cookie' ? 'include' : 'omit',
        }).catch(() => {});
    } catch {
        // A reporter that throws would only bury the original error.
    }
}

export function resetReporterForTests() {
    target = null;
    lastSent.clear();
    recent = [];
}
