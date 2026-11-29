import { Suspense, type ReactNode } from 'react';
import { Link, useParams } from '@tanstack/react-router';
import { useQueries, useSuspenseQuery } from '@tanstack/react-query';
import { cn } from '@petal/ui';
import { dmsQuery, isDmUnread } from '#app/lib/dms';
import { openOverlay } from '#app/lib/overlays';
import { serversQuery } from '#app/lib/queries';
import { isUnread, readsQuery } from '#app/lib/reads';
import { useServices } from '#app/lib/services';
import { DmNav } from '#app/features/dms/DmNav';
import { StatusMenu } from '#app/features/dms/StatusMenu';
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
    const servers = useSuspenseQuery(serversQuery(api)).data;
    const dms = useSuspenseQuery(dmsQuery(api)).data;
    const { serverId, channelId } = useParams({ strict: false });
    const dmUnread = dms.some((d) => d.id !== channelId && isDmUnread(d));
    const reads = useQueries({ queries: servers.map((s) => readsQuery(api, s.id)) });
    const unread = new Set(
        servers.filter((_, i) => reads[i]?.data?.some(isUnread)).map((s) => s.id),
    );
    const mentions = new Map(
        servers.map((s, i) => [
            s.id,
            (reads[i]?.data ?? []).reduce((n, r) => n + r.mentionCount, 0),
        ]),
    );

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
                    {serverId && dmUnread && (
                        <span className="ml-auto text-accent" aria-label="unread messages">
                            •
                        </span>
                    )}
                </Link>
                {servers.map((s) => (
                    <Link
                        key={s.id}
                        to="/servers/$serverId"
                        params={{ serverId: s.id }}
                        className={cn(rowClass, s.id === serverId && activeRowClass)}
                    >
                        <span className="w-[1ch] text-accent">{s.id === serverId ? '▸' : ''}</span>
                        <span
                            className={cn(
                                'truncate',
                                unread.has(s.id) && s.id !== serverId && 'font-bold text-fg',
                            )}
                        >
                            {s.name}
                        </span>
                        {s.id !== serverId && (mentions.get(s.id) ?? 0) > 0 ? (
                            <span
                                className="ml-auto rounded-[3px] bg-accent px-[0.5ch] text-accent-ink"
                                aria-label={`${mentions.get(s.id)} unread mentions`}
                            >
                                @{mentions.get(s.id)}
                            </span>
                        ) : (
                            unread.has(s.id) &&
                            s.id !== serverId && (
                                <span className="ml-auto text-accent" aria-label="unread">
                                    •
                                </span>
                            )
                        )}
                    </Link>
                ))}
                <button
                    type="button"
                    onClick={() => openOverlay('create-server')}
                    className={cn(rowClass, 'w-full')}
                >
                    <span className="w-[1ch] text-accent">+</span>add server
                </button>
                {serverId ? (
                    <Suspense fallback={<SectionHead>…</SectionHead>}>
                        <ServerNav />
                    </Suspense>
                ) : (
                    <DmNav />
                )}
            </div>
            <StatusMenu />
        </nav>
    );
}
