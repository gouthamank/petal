import { Suspense, type ReactNode } from 'react';
import { useParams } from '@tanstack/react-router';
import { strings } from '@petal/strings';
import { DmNav } from '#app/features/dms/DmNav';
import { Pending } from '#app/features/shell/Pending';
import { ResizablePanel } from '#app/features/shell/ResizablePanel';
import { usePortal } from '#app/features/shell/usePortal';
import { ServerNav } from './ServerNav';
import { ServerSwitcher } from './ServerSwitcher';

export const rowClass =
    'petal-row group flex items-center gap-[1ch] px-[1ch] py-[var(--row-pad)] whitespace-nowrap text-dim outline-none hover:bg-bg-2 hover:text-fg focus-visible:bg-select';
export const activeRowClass = 'petal-row-active bg-select !text-fg font-bold';

export function SectionHead({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
    return (
        <div className="petal-section-head mt-4 mb-0.5 flex items-center justify-between px-[1ch] text-dim first:mt-0">
            <span className="truncate">
                <span className="tui-only">── </span>
                {children}
            </span>
            {aside}
        </div>
    );
}

export function NavPane() {
    const { serverId } = useParams({ strict: false });
    const section = usePortal();

    return (
        <ResizablePanel
            id="nav"
            side="left"
            as="nav"
            label={strings.nav.label}
            defaultWidth="30ch"
            min={200}
            max={480}
            className="petal-sidebar border-r border-line"
            bodyClassName="petal-sidebar-body overflow-y-auto py-2"
        >
            <Suspense fallback={<Pending variant="nav" />}>
                <div
                    key={section.startsWith('server:') ? section : 'home'}
                    className="animate-nav-in"
                >
                    {serverId ? (
                        <Suspense fallback={<ServerSwitcher />}>
                            <ServerNav />
                        </Suspense>
                    ) : (
                        <>
                            <ServerSwitcher />
                            <DmNav />
                        </>
                    )}
                </div>
            </Suspense>
        </ResizablePanel>
    );
}
