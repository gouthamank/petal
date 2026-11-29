import { createStore } from '#app/lib/store';

export const inspectorOpen = createStore(false);
export const inspectorPopped = createStore(false);

export function toggleInspector() {
    if (inspectorPopped.get()) inspectorPopped.set(false);
    else inspectorOpen.set(!inspectorOpen.get());
}

export function popOutInspector() {
    inspectorOpen.set(false);
    inspectorPopped.set(true);
}

export function dockInspector() {
    inspectorPopped.set(false);
    inspectorOpen.set(true);
}

const BARS = '▁▂▃▄▅▆▇';

export function levelBars(volume: number | undefined, width = 3): string {
    if (volume === undefined) return BARS[0]!.repeat(width);
    const level = Math.max(0, Math.min(1, (volume + 70) / 50));
    return Array.from({ length: width }, (_, i) => {
        const v = Math.max(0, level - i * 0.15);
        return BARS[Math.min(BARS.length - 1, Math.round(v * (BARS.length - 1)))];
    }).join('');
}
