import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from './cn';

export interface BoxProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
    title?: ReactNode;
    aside?: ReactNode;
    focus?: boolean;
}

export function Box({ title, aside, focus, className, children, ...props }: BoxProps) {
    return (
        <section
            className={cn(
                'petal-box relative rounded-box border px-[1.5ch] pt-4 pb-3',
                focus ? 'border-accent' : 'border-line',
                className,
            )}
            {...props}
        >
            {title && (
                <span
                    className={cn(
                        'petal-box-title absolute -top-[0.8em] left-[1ch] bg-bg px-[0.5ch]',
                        focus ? 'text-accent' : 'text-dim',
                    )}
                >
                    {title}
                </span>
            )}
            {aside && (
                <span className="absolute -top-[0.8em] right-[1ch] bg-bg px-[0.5ch] text-dim">
                    {aside}
                </span>
            )}
            {children}
        </section>
    );
}
