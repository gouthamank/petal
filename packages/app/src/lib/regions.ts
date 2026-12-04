// Panes marked `data-region` form the F6 cycle. A region inside another (a thread's list and composer
// inside the side panel) belongs to the outer one, so the cycle stays one stop per pane.
const REGION = '[data-region]';
const TABBABLE =
    'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select, [tabindex]:not([tabindex="-1"])';

const last = new WeakMap<Element, HTMLElement>();

const visible = (el: Element) => el.getClientRects().length > 0;

function outermost(el: Element | null): HTMLElement | null {
    let region: HTMLElement | null = null;
    for (let at = el?.closest<HTMLElement>(REGION); at; at = at.parentElement?.closest(REGION))
        region = at;
    return region;
}

function regions(): HTMLElement[] {
    return [...document.querySelectorAll<HTMLElement>(REGION)].filter(
        (r) => outermost(r) === r && visible(r) && !r.closest('[inert], [aria-hidden="true"]'),
    );
}

function entry(region: HTMLElement): HTMLElement | null {
    const remembered = last.get(region);
    if (remembered?.isConnected && region.contains(remembered) && visible(remembered))
        return remembered;
    // A pane lands on its main control, then where you are in its list, before any header button.
    const preferred = region.querySelector<HTMLElement>(
        '[data-region-default], [aria-current="page"], [data-row][data-stop]',
    );
    if (preferred && visible(preferred) && !preferred.matches(':disabled')) return preferred;
    if (region.tabIndex >= 0) return region;
    return [...region.querySelectorAll<HTMLElement>(TABBABLE)].find(visible) ?? null;
}

function focusRegion(region: HTMLElement) {
    const target = entry(region);
    if (target) return target.focus();
    region.tabIndex = -1;
    region.focus();
}

export function cycleRegion(step: 1 | -1) {
    const list = regions();
    if (!list.length) return;
    const at = list.findIndex((r) => r.contains(document.activeElement));
    const next =
        at < 0 ? (step > 0 ? 0 : list.length - 1) : (at + step + list.length) % list.length;
    focusRegion(list[next]!);
}

// The composer of the pane focus is in (a thread's own), otherwise the main one.
export function focusComposer() {
    const here = outermost(document.activeElement);
    const inside = here?.querySelector<HTMLElement>(
        '[data-region="composer"] [data-region-default]',
    );
    const target =
        (inside && visible(inside) ? inside : null) ??
        document.querySelector<HTMLElement>('[data-composer]');
    target?.focus();
}

export function trackRegions() {
    const onFocus = (e: FocusEvent) => {
        const region = outermost(e.target as Element);
        if (region) last.set(region, e.target as HTMLElement);
    };
    document.addEventListener('focusin', onFocus);
    return () => document.removeEventListener('focusin', onFocus);
}

// Focus leaving a closing pane goes back to what opened it, or to the composer if that's gone.
// `orphaned` also reclaims focus sitting on the page body (Esc out of the pane's box, then Esc to close).
export function handBack(pane: Element | null, opener: HTMLElement | null, orphaned = false) {
    const active = document.activeElement;
    const stray = orphaned && (!active || active === document.body);
    if (!pane || (!stray && !(active && pane.contains(active)))) return;
    if (opener?.isConnected && opener !== document.body && !pane.contains(opener))
        return opener.focus();
    const composer = document.querySelector<HTMLElement>('[data-composer]');
    if (composer && !pane.contains(composer)) return composer.focus({ preventScroll: true });
    const main = regions().find((r) => !pane.contains(r) && r.dataset.region !== 'nav');
    if (main) focusRegion(main);
}
