import type { HTMLAttributes } from 'react';
import { cn } from './cn';

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
    return (
        <div
            className={cn('rounded-petal border border-line bg-surface p-8 shadow-sm', className)}
            {...props}
        />
    );
}
