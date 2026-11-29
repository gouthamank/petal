import type { ReactNode } from 'react';
import { UserPanel } from './UserPanel';

export function Sidebar({ header, children }: { header: ReactNode; children: ReactNode }) {
    return (
        <aside className="flex w-60 shrink-0 flex-col border-r border-line bg-bg">
            <div className="flex h-12 shrink-0 items-center border-b border-line">{header}</div>
            <div className="flex-1 overflow-y-auto px-2 py-3">{children}</div>
            <UserPanel />
        </aside>
    );
}
