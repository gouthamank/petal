import type { SelectHTMLAttributes } from 'react';
import { cn } from './cn';

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
    return (
        <select
            className={cn(
                'petal-input petal-select h-[2.3em] w-full rounded-box border border-line bg-bg px-[1ch] text-fg outline-none focus:border-accent',
                className,
            )}
            {...props}
        />
    );
}
