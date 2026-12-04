import { expect, it } from 'vitest';
import { ariaKeys, helpRows, keyLabel, keymap, matches, nthLabel } from './keymap';

const key = (k: string, init: KeyboardEventInit = {}) =>
    new KeyboardEvent('keydown', { key: k, ...init });

it('labels bindings the way the keys help shows them', () => {
    expect(keyLabel('palette')).toBe('Ctrl+K');
    expect(keyLabel('mute')).toBe('Ctrl+Shift+M');
    expect(keyLabel('channelPrev', 'channelNext')).toBe('Alt+↑↓');
    expect(keyLabel('vimNext', 'vimPrev')).toBe('j / k');
    expect(keyLabel('vimFirst', 'vimLast')).toBe('gg / G');
    expect(keyLabel('help')).toBe('?');
    expect(keyLabel('msgDelete')).toBe('Delete / Backspace');
    expect(keyLabel('msgReact')).toBe('+');
    expect(ariaKeys('mute')).toBe('Control+Shift+M');
});

it('accepts Cmd or Ctrl for the main modifier and checks the rest exactly', () => {
    const palette = keymap.palette.keys[0]!;
    expect(matches(key('k', { metaKey: true }), palette)).toBe(true);
    expect(matches(key('k', { ctrlKey: true }), palette)).toBe(true);
    expect(matches(key('k'), palette)).toBe(false);
    expect(matches(key('k', { ctrlKey: true, altKey: true }), palette)).toBe(false);

    const mute = keymap.mute.keys[0]!;
    expect(matches(key('M', { ctrlKey: true, shiftKey: true }), mute)).toBe(true);
    expect(matches(key('m', { ctrlKey: true }), mute)).toBe(false);
});

it('matches plain keys by what they type, so ? and G need no shift flag', () => {
    expect(matches(key('?', { shiftKey: true }), keymap.help.keys[0]!)).toBe(true);
    expect(matches(key('G', { shiftKey: true }), keymap.vimLast.keys[0]!)).toBe(true);
    expect(matches(key('g'), keymap.vimLast.keys[0]!)).toBe(false);
    expect(matches(key('k', { ctrlKey: true }), keymap.vimPrev.keys[0]!)).toBe(false);
});

it('lists every key of every binding in the keys help exactly once', () => {
    // A row naming one binding shows all its keys; rows naming several show one key each.
    const listed = helpRows.flatMap((r) =>
        r.ids.length === 1 && r.nth === undefined
            ? keymap[r.ids[0]!].keys.map((_, i) => `${r.ids[0]}:${i}`)
            : r.ids.map((id) => `${id}:${r.nth ?? 0}`),
    );
    const all = Object.entries(keymap).flatMap(([id, b]) => b.keys.map((_, i) => `${id}:${i}`));
    expect(new Set(listed).size).toBe(listed.length);
    expect([...listed].sort()).toEqual(all.sort());
});

it('labels the alternative keys of a binding', () => {
    expect(keyLabel('regionNext', 'regionPrev')).toBe('F6 / Shift+F6');
    expect(nthLabel(1, ['regionNext', 'regionPrev'])).toBe('Ctrl+] / Ctrl+[');
});

it('matches Ctrl-only bindings without Cmd, and F6 with its shift state', () => {
    const next = keymap.regionNext.keys[1]!;
    expect(matches(key(']', { ctrlKey: true }), next)).toBe(true);
    expect(matches(key('å', { ctrlKey: true, code: 'BracketRight' }), next)).toBe(true);
    expect(matches(key(']', { metaKey: true }), next)).toBe(false);
    expect(matches(key('F6'), keymap.regionNext.keys[0]!)).toBe(true);
    expect(matches(key('F6', { shiftKey: true }), keymap.regionNext.keys[0]!)).toBe(false);
    expect(matches(key('F6', { shiftKey: true }), keymap.regionPrev.keys[0]!)).toBe(true);
});
