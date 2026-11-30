import type { ReactNode } from 'react';
import { cn } from './cn';

export function Check({
    checked,
    onChange,
    children,
}: {
    checked: boolean;
    onChange(checked: boolean): void;
    children: ReactNode;
}) {
    return (
        <button
            type="button"
            role="checkbox"
            aria-checked={checked}
            onClick={() => onChange(!checked)}
            className={cn(
                'petal-check text-left outline-none hover:text-fg focus-visible:text-accent',
                checked ? 'text-fg' : 'text-dim',
            )}
        >
            <span aria-hidden className="tui-only text-accent">
                {checked ? '[x]' : '[ ]'}
            </span>{' '}
            {children}
        </button>
    );
}
