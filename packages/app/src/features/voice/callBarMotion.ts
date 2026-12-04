import { useCallback } from 'react';

const RIPPLE_MS = 420;
const SLIDE_MS = 240;

const EASE = 'cubic-bezier(0.4, 0, 0.2, 1)';
const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function centreOf(el: Element, within: DOMRect) {
    const at = el.getBoundingClientRect();
    const x = at.left + at.width / 2 - within.left;
    const y = at.top + at.height / 2 - within.top;
    return {
        x,
        y,
        reach: Math.hypot(Math.max(x, within.width - x), Math.max(y, within.height - y)),
    };
}

// Opening the call page or resizing swaps which bar is shown; only the start of a call plays the entry.
let entered = false;

export function resetCallBarEntry() {
    entered = false;
}

// The reverse of leaving: the bar slides up as solid accent, then the colour gathers into the call glyph.
export function useCallBarEntry() {
    return useCallback((bar: HTMLElement | null) => {
        if (!bar || entered) return;
        entered = true;
        if (typeof bar.animate !== 'function' || reduced()) return;
        const origin = bar.querySelector('[data-call-origin]') ?? bar;
        const { x, y, reach } = centreOf(origin, bar.getBoundingClientRect());
        const veil = document.createElement('div');
        veil.setAttribute('aria-hidden', 'true');
        Object.assign(veil.style, {
            position: 'absolute',
            inset: '0',
            background: 'var(--petal-accent)',
            pointerEvents: 'none',
        });
        bar.append(veil);
        bar.animate([{ transform: 'translateY(100%)' }, { transform: 'none' }], {
            duration: SLIDE_MS,
            easing: 'cubic-bezier(0, 0, 0.2, 1)',
        })
            .finished.then(
                () =>
                    veil.animate(
                        [
                            { clipPath: `circle(${reach}px at ${x}px ${y}px)` },
                            { clipPath: `circle(0px at ${x}px ${y}px)` },
                        ],
                        { duration: RIPPLE_MS, easing: EASE, fill: 'forwards' },
                    ).finished,
            )
            .catch(() => {})
            .finally(() => veil.remove());
    }, []);
}

// The bar unmounts the moment the call ends, so a still copy of it plays the exit on top.
export function playLeaveRipple(button: HTMLElement) {
    const bar = button.closest<HTMLElement>('[data-call-bar]');
    if (!bar || typeof bar.animate !== 'function' || reduced()) return;

    const rect = bar.getBoundingClientRect();
    const { x, y, reach } = centreOf(button, rect);

    const frame = document.createElement('div');
    frame.setAttribute('aria-hidden', 'true');
    Object.assign(frame.style, {
        position: 'fixed',
        left: `${rect.left}px`,
        top: `${rect.top}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
        overflow: 'hidden',
        pointerEvents: 'none',
        zIndex: '40',
    });
    const ghost = bar.cloneNode(true) as HTMLElement;
    ghost.removeAttribute('role');
    ghost.removeAttribute('aria-label');
    Object.assign(ghost.style, {
        position: 'absolute',
        inset: '0',
        margin: '0',
        animation: 'none',
    });
    const ripple = document.createElement('div');
    Object.assign(ripple.style, {
        position: 'absolute',
        inset: '0',
        background: 'var(--petal-err)',
    });
    ghost.append(ripple);
    frame.append(ghost);
    document.body.append(frame);

    ripple
        .animate(
            [
                { clipPath: `circle(0px at ${x}px ${y}px)` },
                { clipPath: `circle(${reach}px at ${x}px ${y}px)` },
            ],
            { duration: RIPPLE_MS, easing: EASE, fill: 'forwards' },
        )
        .finished.then(
            () =>
                ghost.animate([{ transform: 'none' }, { transform: 'translateY(100%)' }], {
                    duration: SLIDE_MS,
                    easing: 'cubic-bezier(0.4, 0, 1, 1)',
                    fill: 'forwards',
                }).finished,
        )
        .catch(() => {})
        .finally(() => frame.remove());
}
