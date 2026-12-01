import { useEffect } from 'react';
import { strings } from '@petal/strings';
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

const keys = strings.voice.keys;

const symbols: Record<string, string> = {
    Backquote: '`',
    Minus: '-',
    Equal: '=',
    BracketLeft: '[',
    BracketRight: ']',
    Backslash: '\\',
    Semicolon: ';',
    Quote: "'",
    Comma: ',',
    Period: '.',
    Slash: '/',
    IntlBackslash: '§',
};

const numpad: Record<string, string> = {
    Add: '+',
    Subtract: '-',
    Multiply: '*',
    Divide: '/',
    Decimal: '.',
    Enter: keys.Enter,
};

type KeyboardWithLayout = { getLayoutMap?(): Promise<Map<string, string>> };

// Codes are physical US positions; the layout map gives what the key prints on this keyboard (Chromium only).
let layout: Map<string, string> | null = null;
void (navigator as Navigator & { keyboard?: KeyboardWithLayout }).keyboard
    ?.getLayoutMap?.()
    .then((map) => (layout = map))
    .catch(() => {});

const isMac = () => /mac/i.test(navigator.platform);

export function keyLabel(code: string): string {
    const printed = layout?.get(code);
    if (printed && printed.trim()) return printed.toUpperCase();
    if (code in symbols) return symbols[code]!;
    if (code.startsWith('Key')) return code.slice(3);
    if (code.startsWith('Digit')) return code.slice(5);
    if (code.startsWith('Numpad')) {
        const rest = code.slice(6);
        return keys.numpad(numpad[rest] ?? rest);
    }
    const base = code.replace(/(Left|Right)$/, '');
    if (base === 'Alt' && isMac()) return keys.AltMac;
    if (base === 'Meta' || base === 'OS') return isMac() ? keys.MetaMac : keys.Meta;
    return ((keys as Record<string, unknown>)[base] as string | undefined) ?? base;
}
