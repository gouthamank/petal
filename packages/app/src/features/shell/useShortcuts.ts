import { useEffect } from 'react';
import { keymap, matches, type BindingId, type Combo } from '#app/lib/keymap';
import { openOverlay, overlay } from '#app/lib/overlays';
import { prefs } from '#app/lib/prefs';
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

const SEQUENCE_MS = 500;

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
            vimNext: () => step(1),
            vimPrev: () => step(-1),
            vimFirst: () => step('first'),
            vimLast: () => step('last'),
        };
        let pending: { first: Combo; at: number } | null = null;

        const onKey = (e: KeyboardEvent) => {
            const busy = !!overlay.get() || isTyping(document.activeElement);
            const vim = prefs.get().vimKeys;
            for (const [id, binding] of Object.entries(keymap) as Array<
                [BindingId, (typeof keymap)[BindingId]]
            >) {
                if (binding.group === 'message' || binding.group === 'stage') continue;
                if (binding.group === 'vim' && !vim) continue;
                const inFields = 'inFields' in binding && binding.inFields;
                if (busy && !inFields) continue;
                for (const k of binding.keys) {
                    const hit = Array.isArray(k)
                        ? !!pending &&
                          pending.first === k[0] &&
                          Date.now() - pending.at < SEQUENCE_MS &&
                          matches(e, k[1]!)
                        : matches(e, k);
                    if (!hit) continue;
                    pending = null;
                    e.preventDefault();
                    run[id]?.();
                    return;
                }
            }
            if (busy) return;
            pending = null;
            for (const binding of Object.values(keymap)) {
                if (binding.group === 'vim' && !vim) continue;
                for (const k of binding.keys)
                    if (Array.isArray(k) && matches(e, k[0]!))
                        pending = { first: k[0]!, at: Date.now() };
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
