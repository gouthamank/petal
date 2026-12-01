import { useEffect, useState } from 'react';

export const PHONE = '(max-width: 640px)';
// No hover and a finger for a pointer: keyboard shortcuts mean nothing here.
export const TOUCH = '(hover: none) and (pointer: coarse)';
// Phone-sized or touch: either way there is no keyboard worth advertising shortcuts for.
export const NO_KEYS = `${PHONE}, ${TOUCH}`;

// CSS hides every key hint off this attribute, so components don't each have to check.
export function watchKeyboard() {
    const mql = query(NO_KEYS);
    if (!mql) return;
    const sync = () => (document.documentElement.dataset.keys = mql.matches ? 'off' : 'on');
    sync();
    mql.addEventListener('change', sync);
}

const query = (q: string) =>
    typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(q) : null;

export function useMediaQuery(q: string): boolean {
    const [matches, setMatches] = useState(() => query(q)?.matches ?? false);
    useEffect(() => {
        const mql = query(q);
        if (!mql) return;
        const sync = () => setMatches(mql.matches);
        sync();
        mql.addEventListener('change', sync);
        return () => mql.removeEventListener('change', sync);
    }, [q]);
    return matches;
}
