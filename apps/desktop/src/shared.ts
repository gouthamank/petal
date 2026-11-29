export interface PetalBridge {
    os: 'mac' | 'windows' | 'linux' | 'unknown';
    openExternal(url: string): void;
    secureStore: {
        get(key: string): Promise<string | null>;
        set(key: string, value: string): Promise<void>;
        delete(key: string): Promise<void>;
    };
    onDeepLink(listener: (url: string) => void): () => void;
    shakeWindow(): void;
}

export const IPC = {
    openExternal: 'petal:open-external',
    secureGet: 'petal:secure-get',
    secureSet: 'petal:secure-set',
    secureDelete: 'petal:secure-delete',
    deepLink: 'petal:deep-link',
    rendererReady: 'petal:renderer-ready',
    shakeWindow: 'petal:shake-window',
} as const;

export const DEEP_LINK_SCHEME = 'petal';
