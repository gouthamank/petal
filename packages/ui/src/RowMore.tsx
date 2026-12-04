import type { KeyboardEvent, MouseEvent } from 'react';
import { cn } from './cn';

// A long-press has no tell with a mouse, so hovering the row shows this; a span, as rows are often links.
export function RowMore({
    label,
    onOpen,
    className,
}: {
    label: string;
    onOpen(): void;
    className?: string;
}) {
    const open = (e: MouseEvent | KeyboardEvent) => {
        e.preventDefault();
        e.stopPropagation();
        onOpen();
    };
    return (
        <span
            role="button"
            tabIndex={0}
            aria-label={label}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={open}
            onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') open(e);
            }}
            className={cn(
                'petal-hover-only shrink-0 rounded-[3px] px-[0.5ch] text-dim opacity-0 outline-none group-hover:opacity-100 hover:bg-select hover:text-fg focus-visible:text-accent focus-visible:opacity-100',
                className,
            )}
        >
            ⋯
        </span>
    );
}
