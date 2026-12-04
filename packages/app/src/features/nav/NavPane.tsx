import { Suspense, type ReactNode } from 'react';
import { useParams } from '@tanstack/react-router';
import { strings } from '@petal/strings';
import { ActionMenu, IconButton } from '@petal/ui';
import { DmNav } from '#app/features/dms/DmNav';
import { Pending } from '#app/features/shell/Pending';
import { ResizablePanel } from '#app/features/shell/ResizablePanel';
import { usePortal } from '#app/features/shell/usePortal';
import { ServerNav } from './ServerNav';
import { ServerSwitcher } from './ServerSwitcher';
import { rowFocus } from '#app/lib/roving';
import { reorderingServer, useServerMenu } from './useServerMenu';

export const rowClass = `petal-row group flex items-center gap-[1ch] px-[1ch] py-[var(--row-pad)] whitespace-nowrap text-dim outline-none hover:bg-bg-2 hover:text-fg ${rowFocus}`;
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

function ServerHeader({ serverId }: { serverId: string }) {
    const menu = useServerMenu({ onReorder: () => reorderingServer.set(serverId) });
    return (
        <>
            <ServerSwitcher
                aside={
                    <ActionMenu
                        title={menu.title}
                        groups={menu.groups}
                        trigger={<IconButton label={strings.nav.server.menu}>⋯</IconButton>}
                    />
                }
            />
            {menu.dialogs}
        </>
    );
}

export function NavPane() {
    const { serverId } = useParams({ strict: false });
    const section = usePortal();
    const body = (
        <Suspense fallback={<Pending variant="nav" />}>
            <div key={section.startsWith('server:') ? section : 'home'} className="animate-nav-in">
                {serverId ? <ServerNav /> : <DmNav />}
            </div>
        </Suspense>
    );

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
            header={
                <Suspense fallback={null}>
                    {serverId ? (
                        <Suspense fallback={<ServerSwitcher />}>
                            <ServerHeader serverId={serverId} />
                        </Suspense>
                    ) : (
                        <ServerSwitcher />
                    )}
                </Suspense>
            }
            headerClassName="!px-0"
            bodyClassName="petal-sidebar-body overflow-y-auto py-2"
        >
            {body}
        </ResizablePanel>
    );
}
