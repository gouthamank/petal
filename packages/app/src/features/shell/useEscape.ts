import { useEffect } from 'react';
import { overlay } from '#app/lib/overlays';
import { isTyping } from './useShortcuts';

// Dialogs, menus and popovers take Esc first; a field gets it to cancel or blur before the panel does.
const LAYER = '[role=dialog], [role=menu], [role=listbox], [data-radix-popper-content-wrapper]';

export function useEscape(onEscape: () => void, active = true) {
    useEffect(() => {
        if (!active) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape' || e.defaultPrevented || overlay.get()) return;
            if (isTyping(e.target as Element) || document.querySelector(LAYER)) return;
            onEscape();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onEscape, active]);
}
