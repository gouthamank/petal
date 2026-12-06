import type {
    MenuAction,
    PrivacyPane,
    ScreenPick,
    ScreenPickRequest,
    TrayAction,
    TrayState,
    UpdateCheck,
} from '@petal/app';

export type {
    MenuAction,
    PrivacyPane,
    ScreenPick,
    ScreenPickRequest,
    TrayAction,
    TrayState,
    UpdateCheck,
};

export interface PetalBridge {
    os: 'mac' | 'windows' | 'linux' | 'unknown';
    version: string;
    openExternal(url: string): void;
    secureStore: {
        get(key: string): Promise<string | null>;
        set(key: string, value: string): Promise<void>;
        delete(key: string): Promise<void>;
    };
    onDeepLink(listener: (url: string) => void): () => void;
    shakeWindow(): void;
    focusWindow(): void;
    setBadge(count: number): void;
    openPrivacySettings(pane: PrivacyPane): void;
    onScreenPick(handler: (request: ScreenPickRequest) => Promise<ScreenPick | null>): () => void;
    stopScreenAudio(): void;
    setTitleBarColors(colors: { background: string; symbols: string }): void;
    setTrayState(state: TrayState): void;
    onTrayAction(listener: (action: TrayAction) => void): () => void;
    onIdleChange(listener: (idle: boolean) => void): () => void;
    onMenuAction(listener: (action: MenuAction) => void): () => void;
    onUpdateReady(listener: (version: string) => void): () => void;
    installUpdate(): void;
    checkForUpdates(): Promise<UpdateCheck>;
}

export const IPC = {
    openExternal: 'petal:open-external',
    secureGet: 'petal:secure-get',
    secureSet: 'petal:secure-set',
    secureDelete: 'petal:secure-delete',
    deepLink: 'petal:deep-link',
    rendererReady: 'petal:renderer-ready',
    shakeWindow: 'petal:shake-window',
    focusWindow: 'petal:focus-window',
    setBadge: 'petal:set-badge',
    openPrivacy: 'petal:open-privacy',
    screenPick: 'petal:screen-pick',
    screenPicked: 'petal:screen-picked',
    screenAudio: 'petal:screen-audio',
    screenAudioStop: 'petal:screen-audio-stop',
    titleBarColors: 'petal:title-bar-colors',
    trayState: 'petal:tray-state',
    trayAction: 'petal:tray-action',
    menuAction: 'petal:menu-action',
    idle: 'petal:idle',
    updateReady: 'petal:update-ready',
    installUpdate: 'petal:install-update',
    checkUpdate: 'petal:check-update',
} as const;

export const DEEP_LINK_SCHEME = 'petal';
export const APP_SCHEME = 'app';
export const APP_HOST = 'petal';
