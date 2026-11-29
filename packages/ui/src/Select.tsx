import type { SelectHTMLAttributes } from 'react';
import { cn } from './cn';

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
    return (
        <select
            className={cn(
                'h-10 w-full rounded-xl border border-line bg-surface px-3 text-sm text-ink outline-none',
                'focus:border-accent focus:ring-3 focus:ring-accent-soft',
                className,
            )}
            {...props}
        />
    );
}
