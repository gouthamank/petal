import { createStore } from './store';

export type MessageLayout = 'inline' | 'grouped' | 'boxed' | 'tree';

export interface Prefs {
    theme: 'system' | 'ink' | 'paper';
    density: 'cozy' | 'compact' | 'dense';
    messageLayout: MessageLayout;
    font: 'bundled' | 'system';
    vimKeys: boolean;
    micId: string | null;
    cameraId: string | null;
    speakerId: string | null;
    noiseSuppression: boolean;
    notifications: boolean;
    pushToTalk: boolean;
    pttKey: string;
}

const KEY = 'petal.prefs';
const defaults: Prefs = {
    theme: 'system',
    density: 'cozy',
    messageLayout: 'tree',
    font: 'bundled',
    vimKeys: false,
    micId: null,
    cameraId: null,
    speakerId: null,
    noiseSuppression: true,
    notifications: true,
    pushToTalk: false,
    pttKey: 'Backquote',
};

// v2 added a roomier cozy; the old compact is now called dense.
const VERSION = 2;

function load(): Prefs {
    try {
        const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Prefs> & {
            v?: number;
        };
        if ((stored.v ?? 1) < 2 && stored.density === 'compact') stored.density = 'dense';
        delete stored.v;
        return { ...defaults, ...stored };
    } catch {
        return defaults;
    }
}

export const prefs = createStore<Prefs>(load());

export function applyPrefs(p: Prefs = prefs.get()) {
    const root = document.documentElement;
    if (p.theme === 'system') delete root.dataset.theme;
    else root.dataset.theme = p.theme;
    root.dataset.density = p.density;
    root.dataset.font = p.font;
}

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
