import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { strings } from '@petal/strings';

// `mod` is Cmd on macOS and Ctrl elsewhere; either is accepted so a Mac keyboard on Linux still works.
// `ctrl` is the Control key only, for bindings whose Cmd version belongs to the browser (Cmd+[ is back).
export interface Combo {
    key: string;
    mod?: boolean;
    ctrl?: boolean;
    shift?: boolean;
    alt?: boolean;
}

// `message` and `stage` keys act on the focused message or the call stage and are handled there,
// not by the global dispatcher.
export type Group = 'general' | 'call' | 'message' | 'stage' | 'vim';

interface Binding {
    keys: Array<Combo | Combo[]>;
    group: Group;
    // Fires while a field has focus; bindings without a modifier never do.
    inFields?: boolean;
}

const s = strings.shell.keys;

export const keymap = {
    palette: { keys: [{ key: 'k', mod: true }], group: 'general', inFields: true },
    channelPrev: { keys: [{ key: 'ArrowUp', alt: true }], group: 'general', inFields: true },
    channelNext: { keys: [{ key: 'ArrowDown', alt: true }], group: 'general', inFields: true },
    unreadPrev: {
        keys: [{ key: 'ArrowUp', alt: true, shift: true }],
        group: 'general',
        inFields: true,
    },
    unreadNext: {
        keys: [{ key: 'ArrowDown', alt: true, shift: true }],
        group: 'general',
        inFields: true,
    },
    help: { keys: [{ key: '?' }], group: 'general' },
    regionNext: {
        keys: [{ key: 'F6' }, { key: ']', ctrl: true }],
        group: 'general',
        inFields: true,
    },
    regionPrev: {
        keys: [
            { key: 'F6', shift: true },
            { key: '[', ctrl: true },
        ],
        group: 'general',
        inFields: true,
    },
    composer: { keys: [{ key: 'i' }], group: 'general' },
    mute: { keys: [{ key: 'm', mod: true, shift: true }], group: 'call', inFields: true },
    deafen: { keys: [{ key: 'd', mod: true, shift: true }], group: 'call', inFields: true },
    camera: { keys: [{ key: 'e', mod: true, shift: true }], group: 'call', inFields: true },
    screen: { keys: [{ key: 's', mod: true, shift: true }], group: 'call', inFields: true },
    inspect: { keys: [{ key: 'i', mod: true, shift: true }], group: 'call', inFields: true },
    msgReply: { keys: [{ key: 'r' }], group: 'message' },
    msgThread: { keys: [{ key: 't' }], group: 'message' },
    msgEdit: { keys: [{ key: 'e' }], group: 'message' },
    msgReact: { keys: [{ key: '+' }], group: 'message' },
    msgCopy: { keys: [{ key: 'c' }], group: 'message' },
    // Backspace is the Mac keyboard's delete key.
    msgDelete: { keys: [{ key: 'Delete' }, { key: 'Backspace' }], group: 'message' },
    stageFull: { keys: [{ key: 'f' }], group: 'stage' },
    tileFull: { keys: [{ key: 'Enter' }], group: 'stage' },
    tilePin: { keys: [{ key: 'p' }], group: 'stage' },
    vimNext: { keys: [{ key: 'j' }], group: 'vim' },
    vimPrev: { keys: [{ key: 'k' }], group: 'vim' },
    vimFirst: { keys: [[{ key: 'g' }, { key: 'g' }]], group: 'vim' },
    vimLast: { keys: [{ key: 'G' }], group: 'vim' },
} satisfies Record<string, Binding>;

export type BindingId = keyof typeof keymap;

// What the keys help lists, in order; a row can show several bindings that share one description.
export const helpRows: Array<{ ids: BindingId[]; label: string; nth?: number }> = [
    { ids: ['palette'], label: s.jump },
    { ids: ['channelPrev', 'channelNext'], label: s.channels },
    { ids: ['unreadPrev', 'unreadNext'], label: s.unread },
    { ids: ['regionNext', 'regionPrev'], label: s.regions },
    { ids: ['regionNext', 'regionPrev'], label: s.regions, nth: 1 },
    { ids: ['composer'], label: s.composer },
    { ids: ['mute'], label: s.mute },
    { ids: ['deafen'], label: s.deafen },
    { ids: ['camera'], label: s.camera },
    { ids: ['screen'], label: s.screen },
    { ids: ['inspect'], label: s.inspector },
    { ids: ['help'], label: s.help },
    { ids: ['msgReply'], label: s.msgReply },
    { ids: ['msgThread'], label: s.msgThread },
    { ids: ['msgEdit'], label: s.msgEdit },
    { ids: ['msgReact'], label: s.msgReact },
    { ids: ['msgCopy'], label: s.msgCopy },
    { ids: ['msgDelete'], label: s.msgDelete },
    { ids: ['stageFull'], label: s.stageFull },
    { ids: ['tileFull'], label: s.tileFull },
    { ids: ['tilePin'], label: s.tilePin },
    { ids: ['vimNext', 'vimPrev'], label: s.vimStep },
    { ids: ['vimFirst', 'vimLast'], label: s.vimEnds },
];

const NAMES: Record<string, string> = {
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    Escape: strings.common.keys.esc,
    Enter: strings.common.keys.enter,
};

const prefix = (c: Combo) =>
    [(c.mod || c.ctrl) && 'Ctrl', c.alt && 'Alt', c.shift && 'Shift'].filter(Boolean).join('+');

// After a modifier a letter reads as its keycap; on its own its case is part of the key (g vs G).
const keyName = (key: string, modified = true) =>
    NAMES[key] ?? (modified && /^[a-z]$/.test(key) ? key.toUpperCase() : key);

const comboLabel = (c: Combo) => {
    const p = prefix(c);
    return p ? `${p}+${keyName(c.key)}` : keyName(c.key, false);
};

const sequenceLabel = (k: Combo | Combo[]) =>
    Array.isArray(k) ? k.map((c) => c.key).join('') : comboLabel(k);

// Arrow pairs with the same modifiers read as one ("Alt+↑↓"); others are listed ("gg / G").
export function keyLabel(...ids: BindingId[]): string {
    // One binding with several keys lists them all ("Delete / Backspace").
    if (ids.length === 1)
        return (keymap[ids[0]!].keys as Array<Combo | Combo[]>).map(sequenceLabel).join(' / ');
    return nthLabel(0, ids);
}

// Labels a binding's alternative keys (F6 or Ctrl+]) by their position.
export function nthLabel(nth: number, ids: BindingId[]): string {
    const firsts = ids.map((id) => (keymap[id].keys as Array<Combo | Combo[]>)[nth]!);
    const arrows = firsts.every((k) => !Array.isArray(k) && k.key.startsWith('Arrow'));
    if (arrows && firsts.length > 1) {
        const combos = firsts as Combo[];
        const p = prefix(combos[0]!);
        if (p && combos.every((c) => prefix(c) === p))
            return `${p}+${combos.map((c) => keyName(c.key)).join('')}`;
    }
    return firsts.map(sequenceLabel).join(' / ');
}

// For aria-keyshortcuts, which spells modifiers out and has no Cmd/Ctrl alias.
export function ariaKeys(id: BindingId): string {
    const c = keymap[id].keys[0] as Combo;
    return [(c.mod || c.ctrl) && 'Control', c.alt && 'Alt', c.shift && 'Shift', keyName(c.key)]
        .filter(Boolean)
        .join('+');
}

const CODES: Record<string, string> = { '[': 'BracketLeft', ']': 'BracketRight' };

export function matches(e: KeyboardEvent | ReactKeyboardEvent, c: Combo): boolean {
    if (!!c.alt !== e.altKey) return false;
    if (c.ctrl) {
        if (!e.ctrlKey || e.metaKey || !!c.shift !== e.shiftKey) return false;
        // Layouts that put brackets behind another key still report the physical key.
        return e.key === c.key || e.code === CODES[c.key];
    }
    if (!!c.mod !== (e.metaKey || e.ctrlKey)) return false;
    // A printable key matches what it types, so "?" and "G" need no shift flag; named keys like F6 do.
    if (!c.mod && !c.alt && c.key.length === 1) return e.key === c.key;
    return !!c.shift === e.shiftKey && e.key.toLowerCase() === c.key.toLowerCase();
}
