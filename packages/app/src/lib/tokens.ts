import type { Platform } from '#app/platform/types';

const KEY = 'session-token';

export interface TokenStore {
    get(): string | null;
    load(): Promise<void>;
    set(token: string): Promise<void>;
    clear(): Promise<void>;
}

export function createTokenStore(platform: Platform): TokenStore {
    let token: string | null = null;
    const store = platform.auth.mode === 'bearer' ? platform.auth.store : null;
    return {
        get: () => token,
        async load() {
            token = (await store?.get(KEY)) ?? null;
        },
        async set(value) {
            token = value;
            await store?.set(KEY, value);
        },
        async clear() {
            token = null;
            await store?.delete(KEY);
        },
    };
}
