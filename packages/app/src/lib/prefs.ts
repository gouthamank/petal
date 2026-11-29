import { createStore } from './store';

export interface Prefs {
    theme: 'system' | 'ink' | 'paper';
    density: 'cozy' | 'compact';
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

function load(): Prefs {
    try {
        return {
            ...defaults,
            ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Prefs>),
        };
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
        localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
        // Private mode or blocked storage: keep the in-memory value for this session.
    }
}
