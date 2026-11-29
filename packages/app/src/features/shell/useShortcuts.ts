import { useEffect } from 'react';
import { openOverlay, overlay } from '../../lib/overlays';
import { prefs } from '../../lib/prefs';
import { toggleDeafen, toggleMute } from '../../voice/controller';
import { toggleInspector } from '../../voice/ui';
import { useChannelNav } from './useChannelNav';

export const isTyping = (el: Element | null) =>
    !!el &&
    (el.tagName === 'INPUT' ||
        el.tagName === 'TEXTAREA' ||
        el.tagName === 'SELECT' ||
        (el as HTMLElement).isContentEditable);

export function useShortcuts() {
    const step = useChannelNav();

    useEffect(() => {
        let lastG = 0;
        const onKey = (e: KeyboardEvent) => {
            const mod = e.metaKey || e.ctrlKey;
            if (mod && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                openOverlay(overlay.get() === 'palette' ? null : 'palette');
                return;
            }
            if (mod && e.shiftKey) {
                const key = e.key.toLowerCase();
                const action =
                    key === 'm'
                        ? toggleMute
                        : key === 'd'
                          ? toggleDeafen
                          : key === 'i'
                            ? toggleInspector
                            : null;
                if (action) {
                    e.preventDefault();
                    void action();
                    return;
                }
            }
            if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
                e.preventDefault();
                step(e.key === 'ArrowDown' ? 1 : -1);
                return;
            }
            if (overlay.get() || mod || e.altKey || isTyping(document.activeElement)) return;
            if (e.key === '?') {
                openOverlay('keys');
                return;
            }
            if (!prefs.get().vimKeys) return;
            if (e.key === 'j' || e.key === 'k') {
                e.preventDefault();
                step(e.key === 'j' ? 1 : -1);
            } else if (e.key === 'G') {
                step('last');
            } else if (e.key === 'g') {
                if (Date.now() - lastG < 500) step('first');
                lastG = Date.now();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [step]);
}
