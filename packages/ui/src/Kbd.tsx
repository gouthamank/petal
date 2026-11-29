import type { ReactNode } from 'react';

export function Kbd({ children }: { children: ReactNode }) {
    return <kbd className="font-mono font-bold text-fg">{children}</kbd>;
}
