import type { ReactNode } from 'react';
import { cn } from './cn';

export function Notice({
    tone = 'info',
    children,
}: {
    tone?: 'info' | 'error' | 'success';
    children: ReactNode;
}) {
    return (
        <div
            role={tone === 'error' ? 'alert' : 'status'}
            className={cn(
                'rounded-xl px-3 py-2.5 text-sm',
                tone === 'info' && 'bg-surface-2 text-ink',
                tone === 'error' && 'bg-danger/10 text-danger',
                tone === 'success' && 'bg-success/10 text-success',
            )}
        >
            {children}
        </div>
    );
}
