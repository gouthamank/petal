export interface Platform {
    kind: 'web' | 'desktop';
    /** Empty means same origin. */
    serverUrl: string;
    os: 'mac' | 'windows' | 'linux' | 'unknown';
    openExternal(url: string): void;
}
