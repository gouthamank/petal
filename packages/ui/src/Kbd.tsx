import type { ReactNode } from 'react';
import { Icon } from './Icon';

export function Kbd({ children }: { children: ReactNode }) {
    return <kbd className="petal-kbd font-mono font-bold text-fg">{children}</kbd>;
}

// A close button labelled with its key on keyboards and a plain cross on touch screens.
export function CloseKey({ children }: { children: ReactNode }) {
    return (
        <>
            <span className="petal-keys-only">{children}</span>
            <span aria-hidden className="petal-touch-only">
                <Icon name="cross" />
            </span>
        </>
    );
}
