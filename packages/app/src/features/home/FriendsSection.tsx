import { useState, type ReactNode } from 'react';
import { useNavigate, useRouter } from '@tanstack/react-router';
import { useQueries, useQuery, useSuspenseQuery } from '@tanstack/react-query';
import type { Channel, Friend, Server } from '@petal/protocol';
import { fill, strings } from '@petal/strings';
import {
    ActionSheet,
    Avatar,
    Box,
    Button,
    cn,
    Dialog,
    DialogFooter,
    Icon,
    IconButton,
    Menu,
    MenuContent,
    MenuItem,
    MenuTrigger,
    nameColor,
} from '@petal/ui';
import { errorMessage } from '#app/lib/errors';
import { friendActions, friendsQuery } from '#app/lib/friends';
import { presence, presenceOf } from '#app/lib/presence';
import { serverQuery, serversQuery } from '#app/lib/queries';
import { useRealtime } from '#app/lib/realtime';
import { Content, named, rich } from '#app/lib/rich';
import { useServices } from '#app/lib/services';
import { flash } from '#app/lib/status';
import { joinVoice } from '#app/voice/controller';
import { participants, voice } from '#app/voice/store';
import { openDm } from '#app/features/dms/openDm';
import { PresenceGlyph } from '#app/features/dms/PresenceGlyph';
import { PeopleProvider, UserName } from '#app/features/profile/UserName';
import { AddFriendDialog } from './AddFriendDialog';
import { PersonCard } from '#app/features/profile/PersonCard';
import { PHONE, useMediaQuery } from '#app/lib/media';

const s = strings.friends;

interface Activity {
    server: Server;
    channel: Channel;
}

// Calls are only visible for servers you share, since voice state only reaches their members.
function useActivity(): (userId: string) => Activity | null {
    const { api } = useServices();
    const servers = useSuspenseQuery(serversQuery(api)).data;
    const details = useQueries({ queries: servers.map((x) => serverQuery(api, x.id)) });
    const calls = participants.use();
    return (userId) => {
        for (const { data } of details) {
            const channel = data?.channels.find(
                (c) => c.type === 'voice' && calls[c.id]?.some((p) => p.userId === userId),
            );
            if (data && channel) return { server: data.server, channel };
        }
        return null;
    };
}

export function FriendsSection({ addButton = true }: { addButton?: boolean }) {
    const services = useServices();
    const { api, queryClient } = services;
    const phone = useMediaQuery(PHONE);
    const router = useRouter();
    const navigate = useNavigate();
    const { socket } = useRealtime();
    const v = voice.use();
    const list = useQuery(friendsQuery(api)).data ?? [];
    const online = presence.use();
    const activityOf = useActivity();
    const [adding, setAdding] = useState(false);
    const [blocking, setBlocking] = useState<Friend | null>(null);
    const [viewing, setViewing] = useState<Friend | null>(null);
    const actions = friendActions(api, queryClient);

    const run = (fn: () => Promise<unknown>) => () =>
        void fn().catch((err: unknown) => flash(errorMessage(err), 'error'));

    const friends = list
        .filter((f) => f.status === 'friend')
        .map((f) => ({
            friend: f,
            status: presenceOf(online, f.user.userId),
            activity: f.sharesActivity ? activityOf(f.user.userId) : null,
        }))
        .sort(
            (a, b) =>
                Number(!a.activity) - Number(!b.activity) ||
                Number(a.status.status === 'offline') - Number(b.status.status === 'offline'),
        );
    const requests = list.filter((f) => f.status !== 'friend');

    const join = (a: Activity) => {
        if (socket && v.channelId !== a.channel.id) {
            void joinVoice(socket, a.channel.id, a.server.id);
        }
        void navigate({
            to: '/servers/$serverId/$channelId',
            params: { serverId: a.server.id, channelId: a.channel.id },
        });
    };

    const blockDialog = (
        <Dialog
            open={!!blocking}
            onOpenChange={(open) => !open && setBlocking(null)}
            title={s.block}
            description={
                blocking && named(s.blockConfirm, { username: `@${blocking.user.username}` })
            }
        >
            <DialogFooter>
                <Button variant="ghost" onClick={() => setBlocking(null)}>
                    {strings.common.cancel}
                </Button>
                <Button
                    variant="danger"
                    onClick={run(async () => {
                        if (blocking) await actions.block(blocking.user.userId);
                        setBlocking(null);
                    })}
                >
                    {s.block}
                </Button>
            </DialogFooter>
        </Dialog>
    );

    if (phone) {
        const listed = friends.filter((f) => f.status.status !== 'offline');
        const away = friends.filter((f) => f.status.status === 'offline');
        const head = (title: string, count: number) => (
            <h2 className="mt-3 mb-1 flex items-center gap-[1ch] px-[2ch] text-[0.9em] text-dim">
                {title} {count}
                <span className="h-px flex-1 bg-line" />
            </h2>
        );
        const square =
            'grid h-[44px] w-[44px] shrink-0 place-items-center rounded-box outline-none focus-visible:ring-2 focus-visible:ring-accent';
        const person = (f: Friend, sub: ReactNode, trailing: ReactNode, open = true) => (
            <div
                key={f.user.userId}
                className={cn(
                    'flex min-h-[56px] items-center gap-[1.5ch] px-[2ch] py-1',
                    open && 'hover:bg-bg-2',
                    f.status === 'friend' &&
                        presenceOf(online, f.user.userId).status === 'offline' &&
                        'opacity-55',
                )}
            >
                <button
                    type="button"
                    disabled={!open}
                    onClick={() => setViewing(f)}
                    className="flex min-w-0 flex-1 items-center gap-[1.5ch] text-left outline-none focus-visible:bg-select disabled:cursor-default"
                >
                    <span className="relative shrink-0">
                        <Avatar name={f.user.name} src={api.assetUrl(f.user.image)} size={36} />
                        {f.status === 'friend' && (
                            <PresenceGlyph
                                userId={f.user.userId}
                                className="absolute -right-1 -bottom-1 rounded-full bg-bg text-[0.75em] leading-none"
                            />
                        )}
                    </span>
                    <span className="min-w-0 flex-1 leading-tight">
                        <span
                            className={cn(
                                'petal-content block truncate',
                                f.status === 'friend' && nameColor(f.user.userId),
                            )}
                        >
                            {f.user.name}
                        </span>
                        <span className="block truncate text-[0.9em] text-dim">{sub}</span>
                    </span>
                </button>
                {trailing}
            </div>
        );
        const friendRow = ({ friend, status, activity }: (typeof friends)[number]) =>
            person(
                friend,
                activity ? (
                    <span className="text-ok">
                        <span aria-hidden>♪ </span>
                        <Content>{activity.channel.name}</Content> ·{' '}
                        <Content>{activity.server.name}</Content>
                    </span>
                ) : status.text ? (
                    <Content>{status.text}</Content>
                ) : (
                    <Content>@{friend.user.username}</Content>
                ),
                activity ? (
                    <Button
                        variant="primary"
                        onClick={() => join(activity)}
                        className="min-h-[36px] shrink-0 rounded-box bg-ok px-[1.5ch] font-bold !text-bg"
                    >
                        {s.join}
                    </Button>
                ) : (
                    <IconButton
                        label={s.message}
                        onClick={() => void openDm(services, router, [friend.user.userId])}
                        className={square}
                    >
                        <Icon name="message" large />
                    </IconButton>
                ),
            );
        return (
            <PeopleProvider people={list.map((f) => f.user)}>
                {requests.length > 0 && head(s.requests, requests.length)}
                {requests.map((f) =>
                    person(
                        f,
                        f.status === 'incoming' ? s.incoming : s.outgoing,
                        f.status === 'incoming' ? (
                            <>
                                <IconButton
                                    label={s.decline}
                                    onClick={run(() => actions.remove(f.user.userId))}
                                    className={cn(square, 'border border-line text-fg')}
                                >
                                    <Icon name="cross" large />
                                </IconButton>
                                <IconButton
                                    label={s.accept}
                                    onClick={run(() => actions.accept(f.user.userId))}
                                    className={cn(
                                        square,
                                        'bg-ok !text-bg hover:!bg-ok hover:brightness-110',
                                    )}
                                >
                                    <Icon name="check" large />
                                </IconButton>
                            </>
                        ) : (
                            <Button
                                variant="ghost"
                                onClick={run(() => actions.remove(f.user.userId))}
                                className="min-h-[44px] shrink-0"
                            >
                                {s.cancel}
                            </Button>
                        ),
                        false,
                    ),
                )}
                {friends.length === 0 && (
                    <p className="mx-[2ch] mt-1 rounded-box border border-dashed border-line p-[2ch] text-dim">
                        {s.empty}
                    </p>
                )}
                {listed.length > 0 && head(s.online, listed.length)}
                {listed.map(friendRow)}
                {away.length > 0 && head(s.offline, away.length)}
                {away.map(friendRow)}
                {viewing && (
                    <ActionSheet
                        open
                        onOpenChange={(open) => !open && setViewing(null)}
                        title={<PersonCard person={viewing.user} isMe={false} />}
                        groups={[
                            [
                                {
                                    key: 'message',
                                    icon: '✉',
                                    label: s.message,
                                    onSelect: () =>
                                        void openDm(services, router, [viewing.user.userId]),
                                },
                            ],
                            [
                                {
                                    key: 'remove',
                                    icon: <Icon name="cross" />,
                                    label: s.remove,
                                    onSelect: run(() => actions.remove(viewing.user.userId)),
                                },
                                {
                                    key: 'block',
                                    icon: '⊘',
                                    tone: 'danger',
                                    label: s.block,
                                    onSelect: () => setBlocking(viewing),
                                },
                            ],
                        ]}
                    />
                )}
                <AddFriendDialog open={adding} onOpenChange={setAdding} />
                {blockDialog}
            </PeopleProvider>
        );
    }

    const row = (f: Friend, extra: ReactNode, sub?: ReactNode) => (
        <div
            key={f.user.userId}
            className="group flex items-center gap-[1ch] px-[1ch] py-[var(--row-pad)] hover:bg-bg-2"
        >
            <Avatar name={f.user.name} src={api.assetUrl(f.user.image)} size={28} />
            <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-[1ch]">
                    {f.status === 'friend' && <PresenceGlyph userId={f.user.userId} />}
                    <UserName
                        userId={f.user.userId}
                        className={cn('truncate', nameColor(f.user.userId))}
                    >
                        {f.user.name}
                    </UserName>
                    {!phone && (
                        <span className="petal-content truncate text-dim">@{f.user.username}</span>
                    )}
                </div>
                {sub && <div className="truncate pl-[2ch] text-dim">{sub}</div>}
            </div>
            <div className="flex shrink-0 items-center gap-[1ch]">{extra}</div>
        </div>
    );

    return (
        <PeopleProvider people={list.map((f) => f.user)}>
            <Box
                title={
                    <>
                        {s.title}
                        {friends.length > 0 && (
                            <span className="text-dim"> ({friends.length})</span>
                        )}
                    </>
                }
                aside={
                    addButton && (
                        <Button variant="ghost" onClick={() => setAdding(true)}>
                            <span aria-hidden>+ </span>
                            {s.add}
                        </Button>
                    )
                }
                className="flex flex-col"
            >
                {friends.length === 0 && <p className="px-[1ch] text-dim">{s.empty}</p>}
                {friends.map(({ friend, status, activity }) =>
                    row(
                        friend,
                        <>
                            {activity && (
                                <Button variant="primary" onClick={() => join(activity)}>
                                    {s.join}
                                </Button>
                            )}
                            {!phone && (
                                <Button
                                    variant="ghost"
                                    onClick={() =>
                                        void openDm(services, router, [friend.user.userId])
                                    }
                                >
                                    {s.message}
                                </Button>
                            )}
                            <Menu>
                                <MenuTrigger asChild>
                                    <IconButton
                                        label={fill(s.actionsFor, { name: friend.user.name })}
                                    >
                                        ⋯
                                    </IconButton>
                                </MenuTrigger>
                                <MenuContent align="end">
                                    {phone && (
                                        <MenuItem
                                            onSelect={() =>
                                                void openDm(services, router, [friend.user.userId])
                                            }
                                        >
                                            {s.message}
                                        </MenuItem>
                                    )}
                                    <MenuItem
                                        onSelect={run(() => actions.remove(friend.user.userId))}
                                    >
                                        {s.remove}
                                    </MenuItem>
                                    <MenuItem tone="danger" onSelect={() => setBlocking(friend)}>
                                        {s.block}
                                    </MenuItem>
                                </MenuContent>
                            </Menu>
                        </>,
                        activity
                            ? rich(s.inCall, {
                                  channel: (
                                      <>
                                          <span aria-hidden>♪ </span>
                                          <Content>{activity.channel.name}</Content>
                                      </>
                                  ),
                                  server: <Content>{activity.server.name}</Content>,
                              })
                            : status.text && <Content>{status.text}</Content>,
                    ),
                )}
            </Box>
            {requests.length > 0 && (
                <Box title={s.requests} className="flex flex-col">
                    {requests.map((f) =>
                        row(
                            f,
                            f.status === 'incoming' ? (
                                <>
                                    <Button
                                        variant="primary"
                                        onClick={run(() => actions.accept(f.user.userId))}
                                    >
                                        {s.accept}
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        onClick={run(() => actions.remove(f.user.userId))}
                                    >
                                        {s.decline}
                                    </Button>
                                </>
                            ) : (
                                <Button
                                    variant="ghost"
                                    onClick={run(() => actions.remove(f.user.userId))}
                                >
                                    {s.cancel}
                                </Button>
                            ),
                            f.status === 'incoming' ? s.incoming : s.outgoing,
                        ),
                    )}
                </Box>
            )}
            <AddFriendDialog open={adding} onOpenChange={setAdding} />
            {blockDialog}
        </PeopleProvider>
    );
}
