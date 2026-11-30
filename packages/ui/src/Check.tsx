import type { ReactNode } from 'react';
import { cn } from './cn';

export function Check({
    checked,
    onChange,
    disabled,
    children,
}: {
    checked: boolean;
    onChange(checked: boolean): void;
    disabled?: boolean;
    children: ReactNode;
}) {
    return (
        <button
            type="button"
            role="checkbox"
            aria-checked={checked}
            disabled={disabled}
            onClick={() => onChange(!checked)}
            className={cn(
                'petal-check text-left outline-none hover:text-fg focus-visible:text-accent disabled:pointer-events-none disabled:opacity-50',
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
