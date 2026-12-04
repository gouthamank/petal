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
