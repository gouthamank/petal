import type { ReactNode } from 'react';
import { cn } from './cn';
import { usePhone } from './useSheet';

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
    // A phone row is one big target: tapping anywhere on it toggles the box.
    const phone = usePhone();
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
                phone &&
                    'flex min-h-[48px] w-full items-center gap-[1ch] rounded-box border border-line px-[1.5ch] py-2.5 hover:bg-bg-2 active:bg-select',
            )}
        >
            <span aria-hidden className={cn('tui-only text-accent', phone && 'shrink-0')}>
                {checked ? '[x]' : '[ ]'}
            </span>{' '}
            {phone ? <span className="min-w-0 flex-1">{children}</span> : children}
        </button>
    );
}
