import type { HTMLAttributes } from 'react';
import { cn } from './cn';

export interface PaneHeaderProps extends HTMLAttributes<HTMLElement> {
    as?: 'div' | 'header';
}

// Fixed height so the tops of side-by-side panes share one line whatever they hold.
export function PaneHeader({ as: Tag = 'div', className, ...props }: PaneHeaderProps) {
    return (
        <Tag
            className={cn(
                'petal-pane-head flex h-[var(--pane-head)] shrink-0 items-center gap-[1ch] overflow-hidden border-b border-line px-[2ch] whitespace-nowrap',
                className,
            )}
            {...props}
        />
    );
}
