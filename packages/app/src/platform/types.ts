export interface SecureStore {
    get(key: string): Promise<string | null>;
    set(key: string, value: string): Promise<void>;
    delete(key: string): Promise<void>;
}

export type PrivacyPane = 'screen' | 'microphone' | 'camera';

export interface ScreenSource {
    id: string;
    name: string;
    kind: 'screen' | 'window';
    thumbnail: string;
    icon: string | null;
}

export interface ScreenPickRequest {
    sources: ScreenSource[];
    audio: boolean;
    permission: 'granted' | 'denied' | 'restricted' | 'not-determined' | 'unknown';
}

export interface ScreenPick {
    sourceId: string;
    audio: boolean;
}

export interface TrayState {
    inCall: boolean;
    muted: boolean;
    deafened: boolean;
}

export type TrayAction = 'mute' | 'deafen' | 'leave';
export type MenuAction = 'settings' | 'about';

export type UpdateCheck = 'none' | 'downloading' | 'ready' | 'disabled' | 'error';

export interface Platform {
    kind: 'web' | 'desktop';
    /** Empty means same origin. */
    serverUrl: string;
    os: 'mac' | 'windows' | 'linux' | 'unknown';
    version?: string;
    auth: { mode: 'cookie' } | { mode: 'bearer'; store: SecureStore };
    router: 'browser' | 'hash';
    openExternal(url: string): void;
    shakeWindow?(): void;
    focusWindow?(): void;
    setBadge?(count: number): void;
    openPrivacySettings?(pane: PrivacyPane): void;
    onDeepLink?(listener: (url: string) => void): () => void;
    onScreenPick?(handler: (request: ScreenPickRequest) => Promise<ScreenPick | null>): () => void;
    // Windows draws the window's caption buttons itself; they take the theme's colours from here.
    setTitleBarColors?(colors: { background: string; symbols: string }): void;
    // Desktop builds that capture a share's audio natively answer each pick with a port of frames, or none.
    screenAudio?: {
        take(): Promise<MessagePort | null>;
        stop(): void;
    };
    tray?: {
        setState(state: TrayState): void;
        onAction(listener: (action: TrayAction) => void): () => void;
    };
    onIdleChange?(listener: (idle: boolean) => void): () => void;
    onMenuAction?(listener: (action: MenuAction) => void): () => void;
    updates?: {
        onReady(listener: (version: string) => void): () => void;
        install(): void;
        check(): Promise<UpdateCheck>;
    };
}
