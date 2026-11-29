import { forwardRef, type InputHTMLAttributes } from 'react';
import { cn } from './cn';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
    function Input({ className, ...props }, ref) {
        return (
            <input
                ref={ref}
                className={cn(
                    'h-10 w-full rounded-xl border border-line bg-surface px-3 text-sm text-ink',
                    'placeholder:text-muted/70 transition outline-none',
                    'focus:border-accent focus:ring-3 focus:ring-accent-soft',
                    'aria-invalid:border-danger',
                    className,
                )}
                {...props}
            />
        );
    },
);
