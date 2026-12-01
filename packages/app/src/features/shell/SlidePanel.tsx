import type { ReactNode } from 'react';
import { cn } from '@petal/ui';
import { PHONE, useMediaQuery } from '#app/lib/media';

// Animates a side panel open and shut by easing its grid column between 0fr and 1fr.
export function SlidePanel({ open, children }: { open: boolean; children: ReactNode }) {
    const phone = useMediaQuery(PHONE);
    if (phone) return open ? children : null;
    return (
        <div
            aria-hidden={!open || undefined}
            inert={!open}
            className={cn(
                'grid shrink-0 transition-[grid-template-columns,opacity] duration-[260ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none',
                open ? 'grid-cols-[1fr] opacity-100' : 'grid-cols-[0fr] opacity-0',
            )}
        >
            <div className="flex min-w-0 justify-end overflow-hidden">{children}</div>
        </div>
    );
}
