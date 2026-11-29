export interface PetalBridge {
    os: 'mac' | 'windows' | 'linux' | 'unknown';
    openExternal(url: string): void;
}

export const IPC = {
    openExternal: 'petal:open-external',
} as const;
