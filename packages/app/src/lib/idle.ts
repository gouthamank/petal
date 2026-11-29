const IDLE_AFTER_MS = 5 * 60_000;
const EVENTS = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'focus'] as const;

let idle = false;

export const isIdle = () => idle;

export function watchIdle(onChange: (idle: boolean) => void, after = IDLE_AFTER_MS) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const set = (next: boolean) => {
        if (next === idle) return;
        idle = next;
        onChange(next);
    };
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
