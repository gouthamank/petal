import type { MicSettings, Suppression } from '#app/audio/micProcessor';
import { createStore } from './store';
import { defaultTheme, skinPalettes, skins, themeFor, type Scheme, type Skin } from './themes';

export type MessageLayout = 'inline' | 'grouped' | 'boxed' | 'tree';

export type CallLayout = 'grid' | 'speaker';
export type CallStrip = 'bottom' | 'side';
export const rootTabs = ['servers', 'direct', 'friends'] as const;
export type RootTab = (typeof rootTabs)[number];

export interface Prefs {
    skin: Skin;
    themeMode: 'system' | 'dark' | 'light';
    darkTheme: string;
    lightTheme: string;
    density: 'cozy' | 'compact' | 'dense';
    messageLayout: MessageLayout;
    font: Font;
    micId: string | null;
    cameraId: string | null;
    speakerId: string | null;
    noiseSuppression: Suppression;
    gateAuto: boolean;
    gateThreshold: number;
    notifications: boolean;
    notificationContent: boolean;
    pushToTalk: boolean;
    pttKey: string;
    callLayout: CallLayout;
    callStrip: CallStrip;
    imagePreviews: boolean;
    rootTab: RootTab;
    // How loud each person (and their screen share) plays for you, 0 to 1; missing means full.
    volumes: Record<string, number>;
    // Emoji you reacted with, newest first; they lead the quick reaction row.
    recentReactions: string[];
}

export const fonts = ['jetbrains', 'fira', 'geist', 'cascadia', 'source', 'system'] as const;
export type Font = (typeof fonts)[number];

const KEY = 'petal.prefs';
const defaults: Prefs = {
    skin: 'tui',
    themeMode: 'system',
    darkTheme: defaultTheme.dark,
    lightTheme: defaultTheme.light,
    density: 'cozy',
    messageLayout: 'tree',
    font: 'jetbrains',
    micId: null,
    cameraId: null,
    speakerId: null,
    noiseSuppression: 'strong',
    gateAuto: true,
    gateThreshold: 0.4,
    notifications: true,
    notificationContent: true,
    pushToTalk: false,
    pttKey: 'Backquote',
    callLayout: 'grid',
    callStrip: 'bottom',
    imagePreviews: true,
    rootTab: 'servers',
    volumes: {},
    recentReactions: [],
};

// v2 added a roomier cozy (old compact is now dense); v3 split theme into a mode plus a theme per scheme;
// v4 turned noise suppression from a switch into a level.
const VERSION = 4;

function load(): Prefs {
    try {
        const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Omit<
            Partial<Prefs>,
            'noiseSuppression'
        > & {
            v?: number;
            theme?: string;
            noiseSuppression?: Suppression | boolean;
        };
        const version = stored.v ?? 1;
        if (version < 2 && stored.density === 'compact') stored.density = 'dense';
        if (version < 3 && stored.theme) {
            stored.themeMode =
                stored.theme === 'ink' ? 'dark' : stored.theme === 'paper' ? 'light' : 'system';
        }
        // Styles other than tui are dev only for now.
        if (!import.meta.env.DEV || (stored.skin && !skins.includes(stored.skin)))
            delete stored.skin;
        if (typeof stored.noiseSuppression === 'boolean')
            stored.noiseSuppression = stored.noiseSuppression ? 'strong' : 'off';
        if ((stored.font as string) === 'bundled') stored.font = 'jetbrains';
        if (stored.font && !fonts.includes(stored.font)) delete stored.font;
        if (stored.rootTab && !rootTabs.includes(stored.rootTab)) delete stored.rootTab;
        delete stored.v;
        delete stored.theme;
        // Vim keys were dropped; an old saved choice is just ignored.
        delete (stored as { vimKeys?: boolean }).vimKeys;
        return { ...defaults, ...(stored as Partial<Prefs>) };
    } catch {
        return defaults;
    }
}

export const prefs = createStore<Prefs>(load());

export const micSettings = (p: Prefs): MicSettings => ({
    suppression: p.noiseSuppression,
    gateAuto: p.gateAuto,
    gateThreshold: p.gateThreshold,
});

export const layoutsFor = (skin: Skin): MessageLayout[] =>
    skin === 'tui' ? ['tree', 'grouped', 'boxed', 'inline'] : ['grouped', 'inline'];

// Tree and boxed are terminal layouts; other styles fall back without overwriting the tui choice.
export const activeLayout = (p: Pick<Prefs, 'skin' | 'messageLayout'>): MessageLayout =>
    layoutsFor(p.skin).includes(p.messageLayout) ? p.messageLayout : 'grouped';

const darkQuery = () =>
    typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;

const resolveScheme = (p: Pick<Prefs, 'themeMode'>): Scheme =>
    p.themeMode === 'system' ? (darkQuery()?.matches ? 'dark' : 'light') : p.themeMode;

export const activeScheme = createStore<Scheme>(resolveScheme(prefs.get()));

export function applyPrefs(p: Prefs = prefs.get()) {
    const root = document.documentElement;
    const skinPalette = p.skin === 'tui' ? undefined : skinPalettes[p.skin];
    const scheme: Scheme = resolveScheme(p);
    const theme = themeFor(scheme, scheme === 'dark' ? p.darkTheme : p.lightTheme);
    const colors = skinPalette ? skinPalette[scheme] : theme.colors;
    root.dataset.skin = p.skin;
    root.dataset.theme = skinPalette ? `${p.skin}-${scheme}` : theme.id;
    root.dataset.scheme = scheme;
    root.toggleAttribute('data-glow', !skinPalette && !!theme.glow);
    root.style.colorScheme = scheme;
    for (const [token, value] of Object.entries(colors)) {
        root.style.setProperty(`--petal-${token}`, value);
    }
    root.dataset.density = p.density;
    root.dataset.font = p.font;
    // Browsers tint their own bars from this, so they match the theme rather than the system scheme.
    document
        .querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
        .forEach((meta) => (meta.content = colors.bg));
    if (activeScheme.get() !== scheme) activeScheme.set(scheme);
}

darkQuery()?.addEventListener('change', () => {
    if (prefs.get().themeMode === 'system') applyPrefs();
});

export function updatePrefs(patch: Partial<Prefs>) {
    const next = { ...prefs.get(), ...patch };
    prefs.set(next);
    applyPrefs(next);
    try {
        localStorage.setItem(KEY, JSON.stringify({ ...next, v: VERSION }));
    } catch {
        // Private mode or blocked storage: keep the in-memory value for this session.
    }
}
