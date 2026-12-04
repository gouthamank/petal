import { prefs, updatePrefs } from '#app/lib/prefs';

export type AudioSource = 'mic' | 'screen-audio';

export const volumeKey = (userId: string, source: AudioSource) =>
    source === 'mic' ? userId : `${userId}:screen`;

export const volumeOf = (volumes: Record<string, number>, userId: string, source: AudioSource) =>
    volumes[volumeKey(userId, source)] ?? 1;

export function setVolume(userId: string, source: AudioSource, value: number) {
    const next = { ...prefs.get().volumes };
    const key = volumeKey(userId, source);
    if (value >= 1) delete next[key];
    else next[key] = Math.max(0, value);
    updatePrefs({ volumes: next });
}

let settable: boolean | undefined;
// iOS Safari ignores an audio element's volume (it always reads back 1), so a slider there would do nothing.
export function canSetVolume() {
    if (settable === undefined) {
        if (typeof Audio === 'undefined') return (settable = false);
        const probe = new Audio();
        probe.volume = 0.5;
        settable = probe.volume === 0.5;
    }
    return settable;
}
