import type { ReactNode } from 'react';
import { useNavigate, useParams } from '@tanstack/react-router';
import { useQueries, useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { fill, strings } from '@petal/strings';
import { Avatar, cn, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@petal/ui';
import { dmsQuery, isDmUnread } from '#app/lib/dms';
import { friendsQuery } from '#app/lib/friends';
import { openOverlay } from '#app/lib/overlays';
import { serversQuery } from '#app/lib/queries';
import { isUnread, readsQuery } from '#app/lib/reads';
import { useServices } from '#app/lib/services';

const s = strings.nav;

function Activity({
    mentions,
    unread,
    requests = 0,
}: {
    mentions: number;
    unread: boolean;
    requests?: number;
}) {
    if (requests > 0) {
        return (
            <span
                className="ml-auto rounded-[3px] bg-accent px-[0.5ch] font-normal text-accent-ink"
                aria-label={fill(strings.friends.badge, { count: requests })}
            >
                +{requests}
            </span>
        );
    }
    if (mentions > 0) {
        return (
            <span
                className="ml-auto rounded-[3px] bg-accent px-[0.5ch] font-normal text-accent-ink"
                aria-label={s.activity.mentions(mentions)}
            >
                @{mentions}
            </span>
        );
    }
    return unread ? (
        <span className="ml-auto font-normal text-accent" aria-label={s.activity.unread}>
            •
        </span>
    ) : null;
}

export function ServerSwitcher({ aside }: { aside?: ReactNode }) {
    const { api } = useServices();
    const navigate = useNavigate();
    const servers = useSuspenseQuery(serversQuery(api)).data;
    const dms = useSuspenseQuery(dmsQuery(api)).data;
    const { serverId, channelId } = useParams({ strict: false });
    const reads = useQueries({ queries: servers.map((s) => readsQuery(api, s.id)) });

    const activity = servers.map((s, i) => ({
        server: s,
        unread: !!reads[i]?.data?.some(isUnread),
        mentions: (reads[i]?.data ?? []).reduce((n, r) => n + r.mentionCount, 0),
    }));
    const dmUnread = dms.some((d) => d.id !== channelId && isDmUnread(d));
    const requests = (useQuery(friendsQuery(api)).data ?? []).filter(
        (f) => f.status === 'incoming',
    ).length;
    const current = servers.find((s) => s.id === serverId);
    const elsewhere = activity.filter((a) => a.server.id !== serverId);
    const elsewhereMentions = elsewhere.reduce((n, a) => n + a.mentions, 0);
    const elsewhereUnread = elsewhere.some((a) => a.unread) || (!!serverId && dmUnread);

    return (
        <div className="mx-[0.5ch] mb-2 flex items-center rounded-[4px] border border-line has-[[data-state=open]]:border-accent">
            <Menu>
                <MenuTrigger asChild>
                    <button
                        type="button"
                        className="flex min-w-0 flex-1 items-center gap-[1ch] px-[0.5ch] py-1 text-left font-bold text-fg outline-none hover:bg-bg-2 focus-visible:bg-select"
                    >
                        <span aria-hidden className="contents">
                            {current ? (
                                <Avatar
                                    name={current.name}
                                    src={api.assetUrl(current.icon)}
                                    size={18}
                                />
                            ) : (
                                <span className="w-[1ch] text-accent">~</span>
                            )}
                        </span>
                        <span className={cn('truncate', current && 'petal-content')}>
                            {current?.name ?? s.home}
                        </span>
                        <span aria-hidden className="font-normal text-dim">
                            ▾
                        </span>
                        <span className="sr-only">, {s.switcher.action}</span>
                        <Activity
                            mentions={elsewhereMentions}
                            unread={elsewhereUnread}
                            requests={serverId ? requests : 0}
                        />
                    </button>
                </MenuTrigger>
                <MenuContent align="start" className="w-[29ch]">
                    <MenuItem
                        icon={<span aria-hidden>~</span>}
                        onSelect={() => void navigate({ to: '/' })}
                    >
                        <span className={cn(!serverId && 'font-bold text-accent')}>{s.home}</span>
                        <Activity
                            mentions={0}
                            unread={!!serverId && dmUnread}
                            requests={requests}
                        />
                    </MenuItem>
                    {activity.map(({ server, unread, mentions }) => {
                        const active = server.id === serverId;
                        return (
                            <MenuItem
                                key={server.id}
                                icon={
                                    <Avatar
                                        name={server.name}
                                        src={api.assetUrl(server.icon)}
                                        size={16}
                                    />
                                }
                                onSelect={() =>
                                    void navigate({
                                        to: '/servers/$serverId',
                                        params: { serverId: server.id },
                                    })
                                }
                            >
                                <span
                                    className={cn(
                                        'petal-content truncate',
                                        active && 'font-bold text-accent',
                                    )}
                                >
                                    {server.name}
                                </span>
                                {!active && <Activity mentions={mentions} unread={unread} />}
                            </MenuItem>
                        );
                    })}
                    <MenuSeparator />
                    <MenuItem
                        icon={<span aria-hidden>+</span>}
                        onSelect={() => openOverlay('create-server')}
                    >
                        {s.switcher.addServer}
                    </MenuItem>
                </MenuContent>
            </Menu>
            {aside && <span className="shrink-0 pr-[0.5ch]">{aside}</span>}
        </div>
    );
}
