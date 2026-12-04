import { useRef, type MouseEvent, type PointerEvent } from 'react';

const HOLD_MS = 450;
const SLOP_PX = 10;

// Touch has no hover or right-click, so holding a row stands in for both; `native` matches keep the browser's menu.
export function useLongPress(
    onLongPress: (() => void) | undefined,
    { native }: { native?: string } = {},
) {
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
    const start = useRef<{ x: number; y: number } | null>(null);
    const down = useRef(false);
    const fired = useRef(false);

    const cancel = () => {
        clearTimeout(timer.current);
        start.current = null;
    };
    const fire = () => {
        cancel();
        fired.current = down.current;
        navigator.vibrate?.(10);
        onLongPress?.();
    };
    const release = () => {
        cancel();
        down.current = false;
    };

    if (!onLongPress) return {};
    const isNative = (e: { target: EventTarget; currentTarget: EventTarget }) => {
        const hit = native ? (e.target as Element).closest?.(native) : null;
        return !!hit && hit !== e.currentTarget;
    };
    return {
        onPointerDown: (e: PointerEvent) => {
            fired.current = false;
            if (e.pointerType === 'mouse' || isNative(e)) return;
            down.current = true;
            start.current = { x: e.clientX, y: e.clientY };
            timer.current = setTimeout(fire, HOLD_MS);
        },
        onPointerMove: (e: PointerEvent) => {
            const s = start.current;
            if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > SLOP_PX) cancel();
        },
        onPointerUp: release,
        onPointerCancel: release,
        // Android also raises contextmenu during a hold, and a mouse right-click lands only here.
        onContextMenu: (e: MouseEvent) => {
            if (isNative(e)) return;
            e.preventDefault();
            if (!(down.current && fired.current)) fire();
        },
        // The release after a hold would otherwise follow the link underneath.
        onClickCapture: (e: MouseEvent) => {
            if (!fired.current) return;
            fired.current = false;
            e.preventDefault();
            e.stopPropagation();
        },
    };
}
