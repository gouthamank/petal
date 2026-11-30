import { useEffect, useState } from 'react';
import { strings } from '@petal/strings';

const DELAY_MS = 300;

// Shown only if the snapshot is slow, so a fast start never flashes a placeholder.
export function Pending({ variant }: { variant: 'nav' | 'page' }) {
    const [shown, setShown] = useState(false);
    useEffect(() => {
        const timer = setTimeout(() => setShown(true), DELAY_MS);
        return () => clearTimeout(timer);
    }, []);
    if (!shown) return null;
    return (
        <div
            role="status"
            aria-label={strings.common.loading}
            className="flex min-w-0 flex-1 animate-fade-in flex-col gap-2 p-[1ch] opacity-60"
        >
            {variant === 'nav' ? (
                [10, 14, 8, 12, 9].map((width, i) => (
                    <div key={i} className="h-[1lh] px-[1ch]">
                        <div
                            className="h-2 translate-y-2 bg-line"
                            style={{ width: `${width}ch` }}
                        />
                    </div>
                ))
            ) : (
                <div className="m-[2ch] flex-1 rounded-box border border-line" />
            )}
        </div>
    );
}
