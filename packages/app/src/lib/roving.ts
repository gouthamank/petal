import { useLayoutEffect, useRef, type FocusEvent, type KeyboardEvent } from 'react';
import { keymap, matches } from './keymap';
import { prefs } from './prefs';

// A list is one tab stop: rows carry `data-row`, one of them tabIndex 0, and arrows move between them.
const ROW = '[data-row]';

export const rowFocus =
    'focus-visible:bg-select focus-visible:shadow-[inset_2px_0_0_var(--petal-accent)]';

// A row that isn't a link or button opens its ⋯ menu, which is otherwise only shown on hover.
function openMenu(row: HTMLElement) {
    const trigger = row.querySelector<HTMLElement>('[aria-haspopup="menu"]');
    if (!trigger) return false;
    trigger.focus();
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    return true;
}

const rowsIn = (list: HTMLElement, rows: string) =>
    [...list.querySelectorAll<HTMLElement>(rows)].filter(
        (r) => r.getClientRects().length > 0 && !r.closest('[inert]') && !r.matches(':disabled'),
    );

function settle(list: HTMLElement, current: HTMLElement, rows: string) {
    for (const row of list.querySelectorAll<HTMLElement>(rows)) {
        row.tabIndex = row === current ? 0 : -1;
        row.toggleAttribute('data-stop', row === current);
    }
}

// `toolbar` is a row of buttons (the call bar): Left/Right move as well as Up/Down.
export function useRovingList<T extends HTMLElement>({
    rows = ROW,
    toolbar = false,
}: { rows?: string; toolbar?: boolean } = {}) {
    const ref = useRef<T>(null);

    // Keeps exactly one row reachable by Tab as rows come and go.
    useLayoutEffect(() => {
        const list = ref.current;
        if (!list) return;
        const all = rowsIn(list, rows);
        const current = all.find((r) => r.matches('[aria-current="page"], [data-region-default]'));
        const kept = all.find((r) => r.hasAttribute('data-stop'));
        // While you're in the list the stop stays put; from outside it follows the open page.
        const stop = list.contains(document.activeElement)
            ? (kept ?? current ?? all[0])
            : (current ?? kept ?? all[0]);
        if (stop) settle(list, stop, rows);
    });

    const onFocus = (e: FocusEvent<T>) => {
        const row = (e.target as HTMLElement).closest<HTMLElement>(rows);
        if (row && ref.current?.contains(row)) settle(ref.current, row, rows);
    };

    const onKeyDown = (e: KeyboardEvent<T>) => {
        // From a row's menu button (where focus lands when its menu closes) the arrows still move rows.
        const row = (e.target as HTMLElement).closest<HTMLElement>(rows);
        // A row being dragged by keyboard owns the arrows.
        if (!row || row.getAttribute('aria-pressed') === 'true') return;
        const menuKey =
            e.key === 'Enter' ||
            e.key === ' ' ||
            e.key === 'ContextMenu' ||
            (e.shiftKey && e.key === 'F10');
        if (menuKey && e.target === row && !row.matches('a, button') && openMenu(row)) {
            e.preventDefault();
            return;
        }
        const all = rowsIn(e.currentTarget, rows);
        const at = all.indexOf(row);
        const vim = prefs.get().vimKeys;
        const next =
            e.key === 'ArrowUp' ||
            (toolbar && e.key === 'ArrowLeft') ||
            (vim && matches(e, keymap.vimPrev.keys[0]!))
                ? all[at - 1]
                : e.key === 'ArrowDown' ||
                    (toolbar && e.key === 'ArrowRight') ||
                    (vim && matches(e, keymap.vimNext.keys[0]!))
                  ? all[at + 1]
                  : e.key === 'Home'
                    ? all[0]
                    : e.key === 'End'
                      ? all.at(-1)
                      : undefined;
        if (!next) return;
        e.preventDefault();
        // Keeps the global j/k (next channel) from also firing.
        e.stopPropagation();
        settle(e.currentTarget, next, rows);
        next.focus();
    };

    return { ref, onFocus, onKeyDown };
}
