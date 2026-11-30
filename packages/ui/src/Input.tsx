import { forwardRef, type InputHTMLAttributes } from 'react';
import { cn } from './cn';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
    function Input({ className, ...props }, ref) {
        return (
            <input
                ref={ref}
                className={cn(
                    'petal-input h-[2.3em] w-full rounded-box border border-line bg-transparent px-[1ch] text-fg caret-accent outline-none',
                    'placeholder:text-dim focus:border-accent aria-invalid:border-err',
                    'disabled:border-dashed disabled:text-dim',
                    className,
                )}
                {...props}
            />
        );
    },
);
