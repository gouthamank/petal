import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@petal/ui';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { handBack } from '#app/lib/regions';

const SLIDE_MS = 260;

// Animates a side panel open and shut by easing its grid column between 0fr and 1fr.
function SlidePanel({ open, children }: { open: boolean; children: ReactNode }) {
    const phone = useMediaQuery(PHONE);
    const pane = useRef<HTMLDivElement>(null);
    const opener = useRef<HTMLElement | null>(null);
    // Runs before the browser drops focus from the now-inert panel.
    useLayoutEffect(() => {
        if (open) opener.current = document.activeElement as HTMLElement | null;
        else handBack(pane.current, opener.current, true);
    }, [open]);
    if (phone) return open ? children : null;
    return (
        <div
            ref={pane}
            aria-hidden={!open || undefined}
            inert={!open}
            className={cn(
                'grid shrink-0 transition-[grid-template-columns,opacity] duration-[260ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none',
                open ? 'grid-cols-[1fr] opacity-100' : 'grid-cols-[0fr] opacity-0',
            )}
        >
            <div className="flex min-w-0 overflow-hidden">{children}</div>
        </div>
    );
}

// One side panel at a time: switching slides the old one out to the edge before the new one slides in,
// so the two never cross while sharing the space.
export function SideSlot<T extends string>({
    active,
    render,
}: {
    active: T | null;
    render(name: T): ReactNode;
}) {
    const phone = useMediaQuery(PHONE);
    const [shown, setShown] = useState<T | null>(active);
    const swapping = shown !== null && shown !== active;

    useEffect(() => {
        if (shown === null && active !== null) return setShown(active);
        if (!swapping) return;
        const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const t = setTimeout(() => setShown(active), reduced ? 0 : SLIDE_MS);
        return () => clearTimeout(t);
    }, [active, shown, swapping]);

    if (phone) return active ? render(active) : null;
    return (
        <SlidePanel open={active !== null && shown === active}>
            {shown !== null && render(shown)}
        </SlidePanel>
    );
}
