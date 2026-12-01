import { createStore } from './store';

const WIDE = '(min-width: 1024px)';

// Starts closed on narrow windows; after that only the toggle decides, across channel switches.
export const sidePanel = createStore(
    typeof window === 'undefined' || !window.matchMedia ? true : window.matchMedia(WIDE).matches,
);

export const toggleSidePanel = () => sidePanel.set(!sidePanel.get());

// Phones only: the nav pane slides over the conversation instead of sitting beside it.
export const navDrawer = createStore(false);

export type PanelId = 'nav' | 'members' | 'thread' | 'inspector';

const WIDTHS_KEY = 'petal.panels';

function loadWidths(): Partial<Record<PanelId, number>> {
    try {
        return JSON.parse(localStorage.getItem(WIDTHS_KEY) ?? '{}') as Partial<
            Record<PanelId, number>
        >;
    } catch {
        return {};
    }
}

export const panelWidths = createStore(loadWidths());

export function setPanelWidth(id: PanelId, width: number | undefined) {
    const next = { ...panelWidths.get() };
    if (width === undefined) delete next[id];
    else next[id] = Math.round(width);
    panelWidths.set(next);
    try {
        localStorage.setItem(WIDTHS_KEY, JSON.stringify(next));
    } catch {
        // Blocked storage: the width still applies for this session.
    }
}
