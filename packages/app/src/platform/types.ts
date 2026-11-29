export interface SecureStore {
    get(key: string): Promise<string | null>;
    set(key: string, value: string): Promise<void>;
    delete(key: string): Promise<void>;
}

export interface Platform {
    kind: 'web' | 'desktop';
    /** Empty means same origin. */
    serverUrl: string;
    os: 'mac' | 'windows' | 'linux' | 'unknown';
    auth: { mode: 'cookie' } | { mode: 'bearer'; store: SecureStore };
    router: 'browser' | 'hash';
    openExternal(url: string): void;
    shakeWindow?(): void;
    onDeepLink?(listener: (url: string) => void): () => void;
}
