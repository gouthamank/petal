import { Suspense, useEffect, type ReactNode } from 'react';
import { useParams } from '@tanstack/react-router';
import { strings } from '@petal/strings';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { navDrawer } from '#app/lib/panels';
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

// Phones only: the nav lives in a drawer, opened from the start of each page's top strip.
export function NavToggle() {
    const phone = useMediaQuery(PHONE);
    const open = navDrawer.use();
    if (!phone) return null;
    return (
        <button
            type="button"
            aria-label={strings.shell.panel.openNav}
            aria-expanded={open}
            onClick={() => navDrawer.set(true)}
            className="-ml-[1ch] self-center px-[1ch] text-accent outline-none focus-visible:bg-select"
        >
            ☰
        </button>
    );
}

export function NavPane() {
    const { serverId } = useParams({ strict: false });
    const section = usePortal();
    const phone = useMediaQuery(PHONE);
    const open = navDrawer.use();

    useEffect(() => {
        if (!phone || !open) return;
        const esc = (e: KeyboardEvent) => e.key === 'Escape' && navDrawer.set(false);
        window.addEventListener('keydown', esc);
        return () => window.removeEventListener('keydown', esc);
    }, [phone, open]);

    const body = (
        <Suspense fallback={<Pending variant="nav" />}>
            <div key={section.startsWith('server:') ? section : 'home'} className="animate-nav-in">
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
    );

    if (phone) {
        if (!open) return null;
        return (
            <>
                <button
                    type="button"
                    aria-label={strings.shell.panel.closeNav}
                    onClick={() => navDrawer.set(false)}
                    className="fixed inset-0 z-30 animate-fade-in bg-bg/70"
                />
                {/* Channels and conversations are links; following one means the drawer has done its job. */}
                <nav
                    aria-label={strings.nav.label}
                    onClick={(e) => {
                        if ((e.target as HTMLElement).closest('a[href]')) navDrawer.set(false);
                    }}
                    className="petal-sidebar fixed inset-y-0 left-0 z-30 flex w-[min(85vw,40ch)] animate-drawer-in flex-col border-r border-line bg-bg"
                >
                    <div className="petal-sidebar-body min-h-0 flex-1 overflow-y-auto py-2">
                        {body}
                    </div>
                </nav>
            </>
        );
    }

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
            {body}
        </ResizablePanel>
    );
}
