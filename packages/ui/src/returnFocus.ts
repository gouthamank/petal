import { useLayoutEffect, useRef } from 'react';

// Radix restores focus to a Trigger, and these dialogs open from state with none, so focus fell to the
// page. Layout effects run before Radix moves focus in, so this still sees what had it.
export function useReturnFocus(open: boolean) {
    const opener = useRef<HTMLElement | null>(null);
    useLayoutEffect(() => {
        if (!open) return;
        const active = document.activeElement as HTMLElement | null;
        // Opened from a menu item, which is gone by close time: return to the button that opened the menu.
        const menu = active?.closest('[role="menu"]');
        const trigger = menu && document.getElementById(menu.getAttribute('aria-labelledby') ?? '');
        opener.current = trigger ?? active;
    }, [open]);
    return (e: Event) => {
        const el = opener.current;
        opener.current = null;
        if (!el?.isConnected || el === document.body) return;
        e.preventDefault();
        el.focus();
    };
}
