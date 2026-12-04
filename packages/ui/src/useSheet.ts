import { useEffect, useState } from 'react';

const SHEET_QUERY = '(pointer: coarse), (max-width: 640px)';

const query = () =>
    typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(SHEET_QUERY);

export function useSheet() {
    const [sheet, setSheet] = useState(() => {
        const q = query();
        return q ? q.matches : false;
    });
    useEffect(() => {
        const q = query();
        if (!q) return;
        const sync = () => setSheet(q.matches);
        sync();
        q.addEventListener('change', sync);
        return () => q.removeEventListener('change', sync);
    }, []);
    return sheet;
}
