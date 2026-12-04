import { useEffect, useState } from 'react';

const SHEET_QUERY = '(pointer: coarse), (max-width: 640px)';
const PHONE_QUERY = '(max-width: 640px)';

const match = (q: string) =>
    typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(q);

function useMedia(q: string) {
    const [on, setOn] = useState(() => {
        const m = match(q);
        return m ? m.matches : false;
    });
    useEffect(() => {
        const m = match(q);
        if (!m) return;
        const sync = () => setOn(m.matches);
        sync();
        m.addEventListener('change', sync);
        return () => m.removeEventListener('change', sync);
    }, [q]);
    return on;
}

export const useSheet = () => useMedia(SHEET_QUERY);
export const usePhone = () => useMedia(PHONE_QUERY);

// iOS lays the keyboard over fixed content instead of resizing the page, so a bottom sheet lifts by the covered height.
export function useKeyboardInset(active: boolean) {
    const [inset, setInset] = useState(0);
    useEffect(() => {
        const vv = typeof window !== 'undefined' ? window.visualViewport : null;
        if (!active || !vv) return setInset(0);
        const sync = () => setInset(Math.max(0, window.innerHeight - vv.height - vv.offsetTop));
        sync();
        vv.addEventListener('resize', sync);
        vv.addEventListener('scroll', sync);
        return () => {
            vv.removeEventListener('resize', sync);
            vv.removeEventListener('scroll', sync);
        };
    }, [active]);
    return inset;
}
