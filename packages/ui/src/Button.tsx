import type { ButtonHTMLAttributes } from 'react';
import { cn } from './cn';

type Variant = 'primary' | 'quiet' | 'danger' | 'ghost';

const variants: Record<Variant, string> = {
    primary: 'bg-accent text-on-accent hover:brightness-105',
    quiet: 'bg-surface-2 text-ink hover:bg-line',
    danger: 'bg-danger text-white hover:brightness-105',
    ghost: 'text-muted hover:bg-surface-2 hover:text-ink',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: Variant;
}

export function Button({ variant = 'primary', className, ...props }: ButtonProps) {
    return (
        <button
            className={cn(
                'inline-flex h-9 items-center justify-center gap-2 rounded-full px-4 text-sm font-medium',
                'transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
                'disabled:pointer-events-none disabled:opacity-50',
                variants[variant],
                className,
            )}
            {...props}
        />
    );
}
