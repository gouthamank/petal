import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from './cn';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
    adornment?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
    { className, adornment, ...props },
    ref,
) {
    const input = (
        <input
            ref={ref}
            className={cn(
                'petal-input h-[2.3em] w-full max-[640px]:h-[48px] rounded-box border border-line bg-transparent px-[1ch] text-fg caret-accent outline-none',
                'placeholder:text-dim focus:border-accent aria-invalid:border-err',
                'disabled:border-dashed disabled:text-dim',
                adornment !== undefined && '!pl-[2.2ch]',
                className,
            )}
            {...props}
        />
    );
    if (adornment === undefined) return input;
    return (
        <span className="relative block w-full">
            <span
                aria-hidden
                className="pointer-events-none absolute inset-y-0 left-[1ch] flex items-center text-dim"
            >
                {adornment}
            </span>
            {input}
        </span>
    );
});
