import { Suspense, type ReactNode } from 'react';
import { Link, useParams } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { Avatar, cn } from '@petal/ui';
import { openOverlay } from '../../lib/overlays';
import { serversQuery } from '../../lib/queries';
import { useServices } from '../../lib/services';
import { useMe } from '../shell/useMe';
import { ServerNav } from './ServerNav';

export const rowClass =
    'group flex items-center gap-[1ch] px-[1ch] whitespace-nowrap text-dim outline-none hover:bg-bg-2 hover:text-fg focus-visible:bg-select';
export const activeRowClass = 'bg-select !text-fg font-bold';

export function SectionHead({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
    return (
        <div className="mt-3 flex items-center justify-between px-[1ch] text-dim first:mt-0">
            <span className="truncate">── {children}</span>
            {aside}
        </div>
    );
}

export function NavPane() {
    const { api } = useServices();
    const me = useMe();
    const servers = useSuspenseQuery(serversQuery(api)).data;
    const { serverId } = useParams({ strict: false });

    return (
        <nav
            aria-label="Navigation"
            className="flex w-[30ch] shrink-0 flex-col border-r border-line"
        >
            <div className="flex-1 overflow-y-auto py-2">
                <SectionHead>servers</SectionHead>
                <Link
                    to="/"
                    className={rowClass}
                    activeOptions={{ exact: true }}
                    activeProps={{ className: activeRowClass }}
                >
                    <span className="w-[1ch] text-accent">~</span>home
                </Link>
                {servers.map((s) => (
                    <Link
                        key={s.id}
                        to="/servers/$serverId"
                        params={{ serverId: s.id }}
                        className={cn(rowClass, s.id === serverId && activeRowClass)}
                    >
                        <span className="w-[1ch] text-accent">{s.id === serverId ? '▸' : ''}</span>
                        <span className="truncate">{s.name}</span>
                    </Link>
                ))}
                <button
                    type="button"
                    onClick={() => openOverlay('create-server')}
                    className={cn(rowClass, 'w-full')}
                >
                    <span className="w-[1ch] text-accent">+</span>add server
                </button>
                {serverId && (
                    <Suspense fallback={<SectionHead>…</SectionHead>}>
                        <ServerNav />
                    </Suspense>
                )}
            </div>
            <Link
                to="/settings"
                className="flex items-center gap-[1ch] border-t border-line px-[1ch] py-1.5 hover:bg-bg-2"
                activeProps={{ className: 'bg-select' }}
            >
                <Avatar name={me.name} src={api.assetUrl(me.image)} size={18} />
                <span className="truncate text-accent">{me.name}</span>
                <span className="ml-auto text-dim">settings</span>
            </Link>
        </nav>
    );
}
