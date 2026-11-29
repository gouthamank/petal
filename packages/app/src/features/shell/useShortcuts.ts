import { useEffect } from 'react';
import { openOverlay, overlay } from '#app/lib/overlays';
import { prefs } from '#app/lib/prefs';
import { actionForKey, type CallAction } from '#app/features/voice/shortcuts';
import { toggleCamera, toggleDeafen, toggleMute, toggleScreen } from '#app/voice/controller';
import { toggleInspector } from '#app/voice/ui';
import { useChannelNav } from './useChannelNav';

export const isTyping = (el: Element | null) =>
    !!el &&
    (el.tagName === 'INPUT' ||
        el.tagName === 'TEXTAREA' ||
        el.tagName === 'SELECT' ||
        (el as HTMLElement).isContentEditable);

function runCallAction(action: CallAction) {
    switch (action) {
        case 'mute':
            return toggleMute();
        case 'deafen':
            return toggleDeafen();
        case 'camera':
            return toggleCamera();
        case 'screen':
            return toggleScreen();
        case 'inspect':
            return toggleInspector();
    }
}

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
                const action = actionForKey(e.key.toLowerCase());
                if (action) {
                    e.preventDefault();
                    void runCallAction(action);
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
