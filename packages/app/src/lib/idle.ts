import type { Platform } from '#app/platform/types';

const IDLE_AFTER_MS = 5 * 60_000;
const EVENTS = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'focus'] as const;

let idle = false;

export const isIdle = () => idle;

export function watchIdle(
    platform: Pick<Platform, 'onIdleChange'>,
    onChange: (idle: boolean) => void,
    after = IDLE_AFTER_MS,
) {
    const set = (next: boolean) => {
        if (next === idle) return;
        idle = next;
        onChange(next);
    };
    if (platform.onIdleChange) {
        const off = platform.onIdleChange(set);
        return () => {
            off();
            idle = false;
        };
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
        clearTimeout(timer);
        timer = setTimeout(() => set(true), after);
    };
    const active = () => {
        set(false);
        arm();
    };
    for (const e of EVENTS) window.addEventListener(e, active, { passive: true });
    arm();
    return () => {
        clearTimeout(timer);
        for (const e of EVENTS) window.removeEventListener(e, active);
        idle = false;
    };
}
