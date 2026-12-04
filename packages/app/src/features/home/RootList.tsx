import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useQueries, useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { dmTitle, type Dm } from '@petal/protocol';
import { fill, strings } from '@petal/strings';
import { ActionSheet, Avatar, Button, cn, Icon, RowMore } from '@petal/ui';
import { dmsQuery, isDmUnread } from '#app/lib/dms';
import { friendsQuery } from '#app/lib/friends';
import { openOverlay } from '#app/lib/overlays';
import { prefs, rootTabs, updatePrefs, type RootTab } from '#app/lib/prefs';
import { serverQuery, serversQuery } from '#app/lib/queries';
import { isUnread, readsQuery } from '#app/lib/reads';
import { Content, rich } from '#app/lib/rich';
import { useServices } from '#app/lib/services';
import { status } from '#app/lib/status';
import { participants } from '#app/voice/store';
import { plainText, shortWhen } from '#app/features/chat/format';
import { PresenceGlyph } from '#app/features/dms/PresenceGlyph';
import { StatusMenu } from '#app/features/dms/StatusMenu';
import { useMe } from '#app/features/shell/useMe';
import { AddFriendDialog } from './AddFriendDialog';
import { useLongPress } from '#app/lib/longPress';
import { ServerScope } from '#app/features/servers/useServer';
import { reorderingServer, useServerMenu } from '#app/features/nav/useServerMenu';
import { FriendsSection } from './FriendsSection';

const s = strings.home.phone;
const activity = strings.nav.activity;

const rowClass =
    'group flex min-h-[56px] items-center gap-[1.5ch] px-[2ch] py-1.5 outline-none hover:bg-bg-2 active:bg-select focus-visible:bg-select';

function Badge({ count, unread, label }: { count: number; unread: boolean; label?: string }) {
    if (count > 0) {
        return (
            <span
                aria-label={label ?? activity.mentions(count)}
                className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-accent px-1.5 text-[0.8em] font-bold text-accent-ink"
            >
                {count}
            </span>
        );
    }
    return unread ? (
        <span aria-label={activity.unread} className="shrink-0 text-accent">
            •
        </span>
    ) : null;
}

function Chevron() {
    return (
        <span aria-hidden className="shrink-0 text-dim">
            ›
        </span>
    );
}

function useServerRows() {
    const { api } = useServices();
    const servers = useSuspenseQuery(serversQuery(api)).data;
    const reads = useQueries({ queries: servers.map((x) => readsQuery(api, x.id)) });
    const details = useQueries({ queries: servers.map((x) => serverQuery(api, x.id)) });
    const calls = participants.use();
    return servers.map((server, i) => {
        const voiceChannels = (details[i]?.data?.channels ?? []).filter((c) => c.type === 'voice');
        const busiest = voiceChannels
            .map((c) => ({ channel: c, count: calls[c.id]?.length ?? 0 }))
            .filter((x) => x.count > 0)
            .sort((a, b) => b.count - a.count)[0];
        return {
            server,
            unread: !!reads[i]?.data?.some(isUnread),
            mentions: (reads[i]?.data ?? []).reduce((n, r) => n + r.mentionCount, 0),
            voice: busiest ?? null,
        };
    });
}

function ServersTab() {
    const { api } = useServices();
    const rows = useServerRows();
    const [sheetFor, setSheetFor] = useState<string | null>(null);
    if (!rows.length) {
        return (
            <div className="mx-[2ch] flex flex-col gap-3 rounded-box border border-dashed border-line p-[2ch] text-dim">
                <p>{s.noServers}</p>
                <Button variant="primary" onClick={() => openOverlay('create-server')}>
                    {strings.home.createServer}
                </Button>
                <Button onClick={() => openOverlay('join-server')}>
                    {strings.home.joinServer}
                </Button>
            </div>
        );
    }
    return (
        <ul>
            {rows.map(({ server, unread, mentions, voice }) => (
                <li key={server.id}>
                    <ServerLink serverId={server.id} onLongPress={() => setSheetFor(server.id)}>
                        <Avatar name={server.name} src={api.assetUrl(server.icon)} size={36} />
                        <span className="min-w-0 flex-1">
                            <span
                                className={cn(
                                    'petal-content block truncate text-fg',
                                    unread && 'font-bold',
                                )}
                            >
                                {server.name}
                            </span>
                            {voice && (
                                <span className="block truncate text-[0.9em] text-ok">
                                    <span aria-hidden>♪ </span>
                                    {rich(s.inVoice, {
                                        count: voice.count,
                                        channel: <Content>{voice.channel.name}</Content>,
                                    })}
                                </span>
                            )}
                        </span>
                        <Badge count={mentions} unread={unread} />
                        <RowMore
                            label={s.actionsFor(server.name)}
                            onOpen={() => setSheetFor(server.id)}
                        />
                        <Chevron />
                    </ServerLink>
                </li>
            ))}
            {sheetFor && <ServerSheet serverId={sheetFor} onDone={() => setSheetFor(null)} />}
        </ul>
    );
}

function ServerLink({
    serverId,
    onLongPress,
    children,
}: {
    serverId: string;
    onLongPress(): void;
    children: ReactNode;
}) {
    const press = useLongPress(onLongPress);
    return (
        <Link
            {...press}
            to="/servers/$serverId"
            params={{ serverId }}
            className={cn(rowClass, 'select-none [-webkit-touch-callout:none]')}
        >
            {children}
        </Link>
    );
}

// The server's ⋯ menu without opening it; stays mounted until any dialog it opened is done.
function ServerSheet({ serverId, onDone }: { serverId: string; onDone(): void }) {
    return (
        <ServerScope serverId={serverId}>
            <ServerSheetBody serverId={serverId} onDone={onDone} />
        </ServerScope>
    );
}

function ServerSheetBody({ serverId, onDone }: { serverId: string; onDone(): void }) {
    const navigate = useNavigate();
    const [open, setOpen] = useState(true);
    const menu = useServerMenu({
        onReorder: () => {
            reorderingServer.set(serverId);
            void navigate({ to: '/servers/$serverId', params: { serverId } });
        },
    });
    useEffect(() => {
        if (!open && !menu.busy) onDone();
    }, [open, menu.busy, onDone]);
    return (
        <>
            <ActionSheet
                open={open}
                onOpenChange={setOpen}
                title={menu.title}
                groups={menu.groups}
            />
            {menu.dialogs}
        </>
    );
}

function Preview({ dm, meId }: { dm: Dm; meId: string }) {
    const p = dm.preview;
    if (!p) return null;
    const text = <Content>{p.content ? plainText(p.content) : s.attachment}</Content>;
    if (p.authorId === meId) return rich(s.mine, { text });
    if (dm.kind === 'group') {
        const name = dm.participants.find((x) => x.userId === p.authorId)?.name;
        if (name) return rich(s.theirs, { name: <Content>{name}</Content>, text });
    }
    return text;
}

function DirectTab() {
    const { api } = useServices();
    const me = useMe();
    const dms = useSuspenseQuery(dmsQuery(api)).data;
    const calls = participants.use();
    if (!dms.length) {
        return (
            <p className="mx-[2ch] rounded-box border border-dashed border-line p-[2ch] text-dim">
                {s.noDms}
            </p>
        );
    }
    return (
        <ul>
            {dms.map((dm) => {
                const title = dmTitle(dm, me.id);
                const other =
                    dm.kind === 'dm' ? dm.participants.find((p) => p.userId !== me.id) : undefined;
                const unread = isDmUnread(dm);
                return (
                    <li key={dm.id}>
                        <Link
                            to="/dm/$channelId"
                            params={{ channelId: dm.id }}
                            className={rowClass}
                        >
                            <span className="relative shrink-0">
                                <Avatar
                                    name={title}
                                    src={api.assetUrl(other?.image ?? null)}
                                    size={36}
                                />
                                {other && (
                                    <PresenceGlyph
                                        userId={other.userId}
                                        className="absolute -right-1 -bottom-1 rounded-full bg-bg text-[0.75em] leading-none"
                                    />
                                )}
                            </span>
                            <span className="min-w-0 flex-1">
                                <span
                                    className={cn(
                                        'petal-content block truncate text-fg',
                                        unread && 'font-bold',
                                    )}
                                >
                                    {title}
                                </span>
                                <span className="block truncate text-[0.9em] text-dim">
                                    {calls[dm.id]?.length ? (
                                        <span className="text-ok">
                                            <Icon name="call" /> {strings.dms.nav.inCall}
                                        </span>
                                    ) : (
                                        <Preview dm={dm} meId={me.id} />
                                    )}
                                </span>
                            </span>
                            <span className="flex shrink-0 flex-col items-end gap-0.5 text-[0.85em] text-dim">
                                {dm.preview && shortWhen(dm.preview.createdAt)}
                                <Badge count={0} unread={unread} />
                            </span>
                        </Link>
                    </li>
                );
            })}
        </ul>
    );
}

function useTabBadges(): Record<RootTab, { count: number; unread: boolean }> {
    const { api } = useServices();
    const rows = useServerRows();
    const dms = useSuspenseQuery(dmsQuery(api)).data;
    const requests = (useQuery(friendsQuery(api)).data ?? []).filter(
        (f) => f.status === 'incoming',
    ).length;
    const unreadDms = dms.filter(isDmUnread).length;
    return {
        servers: {
            count: rows.reduce((n, r) => n + r.mentions, 0),
            unread: rows.some((r) => r.unread),
        },
        direct: { count: unreadDms, unread: unreadDms > 0 },
        friends: { count: requests, unread: false },
    };
}

export function RootList() {
    const tab = prefs.use().rootTab;
    const badges = useTabBadges();
    const [adding, setAdding] = useState(false);
    const toast = status.use();
    const pick = (next: RootTab) => updatePrefs({ rootTab: next });

    const add: Record<RootTab, { label: string; run(): void }> = {
        servers: { label: strings.nav.switcher.addServer, run: () => openOverlay('create-server') },
        direct: { label: strings.dms.nav.newMessage, run: () => openOverlay('new-dm') },
        friends: { label: strings.friends.add, run: () => setAdding(true) },
    };

    let body: ReactNode;
    if (tab === 'servers') body = <ServersTab />;
    else if (tab === 'direct') body = <DirectTab />;
    else body = <FriendsSection addButton={false} />;

    return (
        <main className="relative flex min-w-0 flex-1 flex-col">
            <header className="flex h-[52px] shrink-0 items-center gap-[1ch] border-b border-line px-[2ch]">
                <span aria-hidden className="text-accent">
                    ✿
                </span>
                <h1 className="flex-1 font-bold">{strings.home.wordmark}</h1>
                <StatusMenu compact />
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto pb-24">
                <button
                    type="button"
                    onClick={() => openOverlay('palette')}
                    className="mx-[2ch] mt-3 flex h-[44px] w-[calc(100%-4ch)] items-center gap-[1ch] rounded-box border border-line px-[1.5ch] text-left text-dim outline-none hover:border-dim focus-visible:border-accent"
                >
                    <span aria-hidden className="text-accent">
                        ⌕
                    </span>
                    {s.search}
                </button>
                <div
                    role="tablist"
                    aria-label={s.tabsLabel}
                    className="mx-[2ch] mt-3 flex h-[40px] overflow-hidden rounded-box border border-line"
                >
                    {rootTabs.map((t) => (
                        <button
                            key={t}
                            type="button"
                            role="tab"
                            id={`root-tab-${t}`}
                            aria-selected={t === tab}
                            aria-controls="root-panel"
                            onClick={() => pick(t)}
                            className={cn(
                                'flex flex-1 items-center justify-center gap-[1ch] outline-none focus-visible:text-accent',
                                t === tab
                                    ? 'bg-select font-bold text-fg'
                                    : 'text-dim hover:bg-bg-2 hover:text-fg',
                            )}
                        >
                            {s.tabs[t]}
                            {t !== tab && (
                                <Badge
                                    count={badges[t].count}
                                    unread={badges[t].unread}
                                    label={
                                        t === 'friends'
                                            ? fill(strings.friends.badge, {
                                                  count: badges[t].count,
                                              })
                                            : undefined
                                    }
                                />
                            )}
                        </button>
                    ))}
                </div>
                <div
                    role="tabpanel"
                    id="root-panel"
                    aria-labelledby={`root-tab-${tab}`}
                    className={tab === 'friends' ? 'pt-1' : 'pt-3'}
                >
                    {body}
                </div>
            </div>
            <button
                type="button"
                onClick={add[tab].run}
                className={cn(
                    'absolute right-[2ch] bottom-4 h-[48px] animate-rise rounded-box bg-accent px-[2ch] font-bold text-accent-ink shadow-lg hover:brightness-110 transition-transform duration-200 outline-none focus-visible:ring-2 focus-visible:ring-fg',
                    // A toast rises from the same corner, so the button steps up out of its way.
                    toast && '-translate-y-16',
                )}
            >
                <span aria-hidden>+ </span>
                {add[tab].label}
            </button>
            <AddFriendDialog open={adding} onOpenChange={setAdding} />
        </main>
    );
}
