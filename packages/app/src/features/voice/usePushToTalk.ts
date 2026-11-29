import { useEffect } from 'react';
import { prefs } from '#app/lib/prefs';
import { isTyping } from '#app/features/shell/useShortcuts';
import { pushToTalk } from '#app/voice/controller';

export function usePushToTalk() {
    const { pushToTalk: enabled, pttKey } = prefs.use();

    useEffect(() => {
        if (!enabled) return;
        const down = (e: KeyboardEvent) => {
            if (e.code !== pttKey || e.repeat || isTyping(document.activeElement)) return;
            e.preventDefault();
            pushToTalk(true);
        };
        const up = (e: KeyboardEvent) => {
            if (e.code === pttKey) pushToTalk(false);
        };
        // Releasing the key in another app never reaches us.
        const release = () => pushToTalk(false);
        window.addEventListener('keydown', down);
        window.addEventListener('keyup', up);
        window.addEventListener('blur', release);
        return () => {
            window.removeEventListener('keydown', down);
            window.removeEventListener('keyup', up);
            window.removeEventListener('blur', release);
            pushToTalk(false);
        };
    }, [enabled, pttKey]);
}

export const keyLabel = (code: string) =>
    code === 'Backquote'
        ? '`'
        : code.startsWith('Key')
          ? code.slice(3).toLowerCase()
          : code.startsWith('Digit')
            ? code.slice(5)
            : code.replace(/(Left|Right)$/, '').toLowerCase();
