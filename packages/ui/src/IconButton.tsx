import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from './cn';

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    label: string;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
    { label, className, ...props },
    ref,
) {
    return (
        <button
            ref={ref}
            type="button"
            aria-label={label}
            className={cn(
                'inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted transition',
                'hover:bg-surface-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-accent',
                className,
            )}
            {...props}
        />
    );
});
