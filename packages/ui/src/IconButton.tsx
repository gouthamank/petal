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
                'inline-flex min-w-[2ch] items-center justify-center rounded-[3px] px-[0.5ch] text-dim outline-none',
                'hover:bg-select hover:text-fg focus-visible:text-accent',
                className,
            )}
            {...props}
        />
    );
});
