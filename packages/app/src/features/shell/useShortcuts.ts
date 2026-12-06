import { useEffect } from 'react';
import { keymap, matches, type BindingId } from '#app/lib/keymap';
import { openOverlay, overlay } from '#app/lib/overlays';
import { cycleRegion, focusComposer, trackRegions } from '#app/lib/regions';
import { toggleCamera, toggleDeafen, toggleMute, toggleScreen } from '#app/voice/controller';
import { toggleInspector } from '#app/voice/ui';
import { useChannelNav, useUnreadNav } from './useChannelNav';

export const isTyping = (el: Element | null) =>
    !!el &&
    (el.tagName === 'INPUT' ||
        el.tagName === 'TEXTAREA' ||
        el.tagName === 'SELECT' ||
        (el as HTMLElement).isContentEditable);

const dialogOpen = () => !!document.querySelector('[role=dialog]');

export function useShortcuts() {
    const step = useChannelNav();
    const unread = useUnreadNav();

    useEffect(() => {
        const run: Partial<Record<BindingId, () => void>> = {
            palette: () => openOverlay(overlay.get() === 'palette' ? null : 'palette'),
            channelPrev: () => step(-1),
            channelNext: () => step(1),
            unreadPrev: () => unread(-1),
            unreadNext: () => unread(1),
            help: () => openOverlay('keys'),
            regionNext: () => !dialogOpen() && cycleRegion(1),
            regionPrev: () => !dialogOpen() && cycleRegion(-1),
            composer: () => focusComposer(),
            mute: () => void toggleMute(),
            deafen: () => void toggleDeafen(),
            camera: () => void toggleCamera(),
            screen: () => void toggleScreen(),
            inspect: () => toggleInspector(),
        };

        const onKey = (e: KeyboardEvent) => {
            const busy = !!overlay.get() || isTyping(document.activeElement);
            for (const [id, binding] of Object.entries(keymap) as Array<
                [BindingId, (typeof keymap)[BindingId]]
            >) {
                if (binding.group === 'message' || binding.group === 'stage') continue;
                const inFields = 'inFields' in binding && binding.inFields;
                if (busy && !inFields) continue;
                if (!binding.keys.some((k) => matches(e, k))) continue;
                e.preventDefault();
                run[id]?.();
                return;
            }
        };
        window.addEventListener('keydown', onKey);
        const untrack = trackRegions();
        return () => {
            window.removeEventListener('keydown', onKey);
            untrack();
        };
    }, [step, unread]);
}
