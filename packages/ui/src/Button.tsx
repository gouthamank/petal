import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from './cn';

type Variant = 'default' | 'primary' | 'danger' | 'ghost';

const tones: Record<Variant, string> = {
    default: 'text-fg hover:bg-fg hover:text-bg focus-visible:bg-fg focus-visible:text-bg',
    primary:
        'text-accent hover:bg-accent hover:text-accent-ink focus-visible:bg-accent focus-visible:text-accent-ink',
    danger: 'text-err hover:bg-err hover:text-bg focus-visible:bg-err focus-visible:text-bg',
    ghost: 'text-dim hover:text-fg focus-visible:text-fg',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: Variant;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
    { variant = 'default', className, children, type = 'button', ...props },
    ref,
) {
    const bracket = variant !== 'ghost';
    return (
        <button
            ref={ref}
            type={type}
            data-variant={variant}
            className={cn(
                'petal-btn group inline-flex items-center justify-center whitespace-nowrap outline-none select-none',
                'disabled:pointer-events-none disabled:text-dim',
                tones[variant],
                className,
            )}
            {...props}
        >
            {bracket && (
                <span aria-hidden className="tui-only opacity-60">
                    [&nbsp;
                </span>
            )}
            {/* One inline box, so spaces next to nested spans survive flex layout. */}
            <span>{children}</span>
            {bracket && (
                <span aria-hidden className="tui-only opacity-60">
                    &nbsp;]
                </span>
            )}
        </button>
    );
});
