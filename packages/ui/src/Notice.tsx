import type { ReactNode } from 'react';
import { cn } from './cn';
import { Icon } from './Icon';

const glyph = { info: '·', error: <Icon name="cross" />, success: <Icon name="check" /> };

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
                'flex gap-[1ch] rounded-box border px-[1ch] py-1.5',
                tone === 'info' && 'border-line text-fg',
                tone === 'error' && 'border-err/60 text-err',
                tone === 'success' && 'border-ok/60 text-ok',
            )}
        >
            <span aria-hidden>{glyph[tone]}</span>
            <div className="min-w-0">{children}</div>
        </div>
    );
}
