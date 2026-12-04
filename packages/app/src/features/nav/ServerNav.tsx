import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useRouter } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
    closestCenter,
    DndContext,
    KeyboardSensor,
    PointerSensor,
    useSensor,
    useSensors,
    type DragEndEvent,
} from '@dnd-kit/core';
import {
    SortableContext,
    sortableKeyboardCoordinates,
    useSortable,
    verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
    type Channel,
    type ChannelType,
    type Participant,
    type ServerDetail,
} from '@petal/protocol';
import {
    ActionMenu,
    ActionSheet,
    Avatar,
    cn,
    Icon,
    IconButton,
    nameColor,
    Sheet,
    type Action,
} from '@petal/ui';
import { strings } from '@petal/strings';
import { joinVoice } from '#app/voice/controller';
import { participants, voice } from '#app/voice/store';
import { useRealtime } from '#app/lib/realtime';
import { ModerationMenu, useModerationActions } from '#app/features/voice/ModerationMenu';
import { useSpeaking } from '#app/features/voice/useSpeaking';
import { moveChannel } from '#app/lib/channels';
import { errorMessage } from '#app/lib/errors';
import { keys, membersQuery } from '#app/lib/queries';
import { can } from '#app/lib/permissions';
import { isUnread, readsQuery } from '#app/lib/reads';
import { useServices } from '#app/lib/services';
import { flash } from '#app/lib/status';
import { CreateChannelDialog } from '#app/features/servers/dialogs/CreateChannelDialog';
import { EditChannelDialog } from '#app/features/servers/dialogs/EditChannelDialog';
import { InviteDialog } from '#app/features/servers/dialogs/InviteDialog';
import { LeaveServerDialog } from '#app/features/servers/dialogs/LeaveServerDialog';
import {
    ServerSettingsDialog,
    type SettingsTab,
} from '#app/features/servers/dialogs/ServerSettingsDialog';
import { usePermissions } from '#app/features/servers/useServer';
import { PhoneBack } from '#app/features/shell/PhoneBack';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { useMe } from '#app/features/shell/useMe';
import { useLongPress } from '#app/lib/longPress';
import { sidePanel } from '#app/lib/panels';
import { Content } from '#app/lib/rich';
import { openDm } from '#app/features/dms/openDm';
import { ProfileCard, type Person } from '#app/features/profile/UserName';
import { actions, useCopyChannelLink, useMarkRead } from './serverActions';
import { activeRowClass, rowClass, SectionHead } from './NavPane';
import { ServerSwitcher } from './ServerSwitcher';

const s = strings.nav;
const sm = strings.voice.moderation;
const tile = strings.voice.tile;
const touchIcon = '-mr-[1ch] h-[44px] w-[44px]';

type DialogState =
    | { kind: 'invite' }
    | { kind: 'settings'; tab: SettingsTab }
    | { kind: 'leave' }
    | { kind: 'create-channel'; type: ChannelType }
    | { kind: 'edit-channel'; channel: Channel; initial?: 'overview' | 'permissions' | 'delete' }
    | null;

export function ServerNav() {
    const { api, queryClient } = useServices();
    const perms = usePermissions();
    const { server, channels } = perms.detail;
    const me = useMe();
    const reads = useQuery(readsQuery(api, server.id)).data;
    const voiceHere = participants.use();
    const { socket } = useRealtime();
    const members = useQuery(membersQuery(api, server.id)).data;
    const memberById = new Map((members ?? []).map((m) => [m.userId, m]));
    const { channelId: activeId } = useParams({ strict: false });
    const [dialog, setDialog] = useState<DialogState>(null);
    const close = (open: boolean) => !open && setDialog(null);
    const phone = useMediaQuery(PHONE);
    const navigate = useNavigate();
    const manage = perms.can('manageChannels');
    const [reordering, setReordering] = useState(false);
    // Dragging would fight scrolling on a touch screen; phones drag by a handle in reorder mode instead.
    const sortable = manage && (!phone || reordering);
    const [sheetFor, setSheetFor] = useState<Channel | null>(null);
    const markRead = useMarkRead(server.id);
    const copyLink = useCopyChannelLink();
    const readOf = (id: string) => reads?.find((r) => r.channelId === id);
    const settings =
        perms.can('manageServer') || perms.can('manageRoles') || perms.can('manageInvites');

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
        // Enter must keep opening the focused channel link, so only Space picks a channel up.
        useSensor(KeyboardSensor, {
            coordinateGetter: sortableKeyboardCoordinates,
            keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] },
        }),
    );

    const lastDragEnd = useRef(0);
    // dnd-kit stops the post-drag click before React sees it, so the link's href must be cancelled natively.
    useEffect(() => {
        const cancel = (e: globalThis.MouseEvent) => {
            if (Date.now() - lastDragEnd.current < 250) e.preventDefault();
        };
        window.addEventListener('click', cancel, true);
        return () => window.removeEventListener('click', cancel, true);
    }, []);

    const onDragEnd = async ({ active, over }: DragEndEvent) => {
        lastDragEnd.current = Date.now();
        if (!over) return;
        const next = moveChannel(channels, String(active.id), String(over.id));
        if (!next) return;
        const key = keys.server(server.id);
        const previous = queryClient.getQueryData<ServerDetail>(key);
        queryClient.setQueryData<ServerDetail>(key, (d) => (d ? { ...d, channels: next } : d));
        try {
            await api.put(`/api/servers/${server.id}/channels/order`, {
                channelIds: next.map((c) => c.id),
            });
        } catch (err) {
            queryClient.setQueryData(key, previous);
            flash(errorMessage(err), 'error');
        }
    };

    const unreadIds = channels.filter((c) => isUnread(readOf(c.id))).map((c) => c.id);
    const firstText = channels.find((c) => c.type === 'text');
    const serverGroups: Action[][] = [
        actions(
            perms.can('createInvites') && {
                key: 'invite',
                icon: '+',
                label: s.server.invite,
                onSelect: () => setDialog({ kind: 'invite' }),
            },
            phone &&
                firstText && {
                    key: 'members',
                    icon: '&',
                    label: s.server.members,
                    onSelect: () => {
                        sidePanel.set(true);
                        void navigate({
                            to: '/servers/$serverId/$channelId',
                            params: { serverId: server.id, channelId: firstText.id },
                        });
                    },
                },
            settings && {
                key: 'settings',
                icon: '⚙',
                label: s.server.settings,
                onSelect: () => setDialog({ kind: 'settings', tab: 'general' }),
            },
            manage && {
                key: 'create',
                icon: '#',
                label: s.server.createChannel,
                onSelect: () => setDialog({ kind: 'create-channel', type: 'text' }),
            },
            manage &&
                phone && {
                    key: 'reorder',
                    icon: '≡',
                    label: s.server.reorder,
                    onSelect: () => setReordering(true),
                },
            unreadIds.length > 0 && {
                key: 'read',
                icon: '✓',
                label: s.server.markAllRead,
                onSelect: () => markRead(unreadIds),
            },
        ),
        [
            perms.owner
                ? {
                      key: 'delete',
                      icon: '✗',
                      tone: 'danger',
                      label: s.server.delete,
                      onSelect: () => setDialog({ kind: 'settings', tab: 'danger' }),
                  }
                : {
                      key: 'leave',
                      icon: '←',
                      tone: 'danger',
                      label: s.server.leave,
                      onSelect: () => setDialog({ kind: 'leave' }),
                  },
        ],
    ];

    const serverMenu = (
        <ActionMenu
            title={
                <span className="flex items-center gap-[1.5ch] font-normal">
                    <Avatar name={server.name} src={api.assetUrl(server.icon)} size={28} />
                    <span className="min-w-0">
                        <b className="petal-content block truncate text-fg">{server.name}</b>
                        <span className="block text-[0.9em] text-dim">
                            {members && s.server.memberCount(members.length)}
                            {perms.owner && <> · {s.server.youOwn}</>}
                        </span>
                    </span>
                </span>
            }
            groups={serverGroups}
            trigger={
                <IconButton label={s.server.menu} className={cn(phone && touchIcon)}>
                    ⋯
                </IconButton>
            }
        />
    );

    const channelGroups = (c: Channel): Action[][] => {
        const editable = can(perms.channel(c.id), 'manageChannels');
        return [
            actions(
                isUnread(readOf(c.id)) && {
                    key: 'read',
                    icon: '✓',
                    label: s.channel.markRead,
                    onSelect: () => markRead([c.id]),
                },
                {
                    key: 'copy',
                    icon: <Icon name="link" />,
                    label: s.channel.copyLink,
                    onSelect: () => void copyLink(c),
                },
                editable && {
                    key: 'edit',
                    icon: '⚙',
                    label: s.channel.editChannel,
                    onSelect: () => setDialog({ kind: 'edit-channel', channel: c }),
                },
                editable && {
                    key: 'permissions',
                    icon: '◎',
                    label: s.channel.permissions,
                    onSelect: () =>
                        setDialog({ kind: 'edit-channel', channel: c, initial: 'permissions' }),
                },
            ),
            actions(
                editable && {
                    key: 'delete',
                    icon: '✗',
                    tone: 'danger',
                    label: s.channel.delete,
                    onSelect: () =>
                        setDialog({ kind: 'edit-channel', channel: c, initial: 'delete' }),
                },
            ),
        ];
    };

    const joinIfEmpty = (channelId: string) => {
        const current = voice.get();
        const inThisCall = current.channelId === channelId && current.status !== 'idle';
        if (!socket || inThisCall || (voiceHere[channelId] ?? []).length) return;
        void joinVoice(socket, channelId, server.id);
    };

    const section = (type: ChannelType) => {
        const list = channels.filter((c) => c.type === type);
        const items = list.map((channel) => (
            <ChannelRow
                key={channel.id}
                channel={channel}
                unread={
                    channel.id !== activeId &&
                    isUnread(reads?.find((r) => r.channelId === channel.id))
                }
                mentions={
                    channel.id === activeId
                        ? 0
                        : (reads?.find((r) => r.channelId === channel.id)?.mentionCount ?? 0)
                }
                sortable={sortable}
                handle={reordering}
                editable={!phone && can(perms.channel(channel.id), 'manageChannels')}
                onEdit={() => setDialog({ kind: 'edit-channel', channel })}
                onLongPress={phone && !reordering ? () => setSheetFor(channel) : undefined}
                onOpen={
                    channel.type === 'voice' && !phone ? () => joinIfEmpty(channel.id) : undefined
                }
            >
                {channel.type === 'voice' &&
                    !reordering &&
                    (voiceHere[channel.id] ?? []).map((p) => {
                        const member = memberById.get(p.userId);
                        return (
                            <VoiceParticipant
                                key={p.userId}
                                serverId={server.id}
                                channelId={channel.id}
                                participant={p}
                                person={member ?? null}
                                isMe={p.userId === me.id}
                                phone={phone}
                            />
                        );
                    })}
            </ChannelRow>
        ));
        return (
            <>
                <SectionHead
                    aside={
                        manage &&
                        !reordering && (
                            <IconButton
                                label={s.server.createOfType[type]}
                                className={cn(phone && touchIcon)}
                                onClick={() => setDialog({ kind: 'create-channel', type })}
                            >
                                +
                            </IconButton>
                        )
                    }
                >
                    {s.server.sections[type]}
                </SectionHead>
                {sortable ? (
                    <DndContext
                        sensors={sensors}
                        collisionDetection={closestCenter}
                        onDragEnd={(e) => void onDragEnd(e)}
                    >
                        <SortableContext
                            items={list.map((c) => c.id)}
                            strategy={verticalListSortingStrategy}
                        >
                            {items}
                        </SortableContext>
                    </DndContext>
                ) : (
                    items
                )}
            </>
        );
    };

    return (
        <>
            {phone && reordering ? (
                <>
                    <header className="sticky top-0 z-10 flex h-[52px] items-center gap-[1ch] border-b border-line bg-bg px-[2ch]">
                        <h1 className="min-w-0 flex-1 truncate font-bold">{s.reorder.title}</h1>
                        <button
                            type="button"
                            onClick={() => setReordering(false)}
                            className="-mr-[1ch] min-h-[44px] px-[1ch] font-bold text-accent outline-none focus-visible:bg-select"
                        >
                            {s.reorder.done}
                        </button>
                    </header>
                    <p className="mx-[2ch] mt-3 rounded-box bg-bg-2 px-[1.5ch] py-2 text-[0.9em] text-dim">
                        {s.reorder.hint}
                    </p>
                </>
            ) : phone ? (
                <>
                    <header className="sticky top-0 z-10 flex h-[52px] items-center gap-[1ch] border-b border-line bg-bg px-[2ch]">
                        <PhoneBack
                            to={strings.home.phone.tabs.servers}
                            onBack={() => void navigate({ to: '/', search: { tab: 'servers' } })}
                        />
                        <Avatar name={server.name} src={api.assetUrl(server.icon)} size={24} />
                        <h1 className="petal-content min-w-0 flex-1 truncate font-bold">
                            {server.name}
                        </h1>
                        {serverMenu}
                    </header>
                    {perms.can('createInvites') && (
                        <button
                            type="button"
                            onClick={() => setDialog({ kind: 'invite' })}
                            className="mx-[2ch] mt-3 flex min-h-[48px] w-[calc(100%-4ch)] items-center gap-[1ch] rounded-box border border-dashed border-line px-[1.5ch] text-left text-accent outline-none focus-visible:border-accent"
                        >
                            <span aria-hidden>+</span>
                            {s.server.invite}
                            {members && (
                                <span className="ml-auto text-[0.9em] text-dim">
                                    {s.server.memberCount(members.length)}
                                </span>
                            )}
                        </button>
                    )}
                </>
            ) : (
                <ServerSwitcher aside={serverMenu} />
            )}
            {section('text')}
            {section('voice')}

            <InviteDialog
                open={dialog?.kind === 'invite'}
                onOpenChange={close}
                serverId={server.id}
            />
            <ServerSettingsDialog
                open={dialog?.kind === 'settings'}
                onOpenChange={close}
                initialTab={dialog?.kind === 'settings' ? dialog.tab : 'general'}
            />
            <LeaveServerDialog open={dialog?.kind === 'leave'} onOpenChange={close} />
            <CreateChannelDialog
                open={dialog?.kind === 'create-channel'}
                onOpenChange={close}
                serverId={server.id}
                initialType={dialog?.kind === 'create-channel' ? dialog.type : 'text'}
            />
            {sheetFor && (
                <ActionSheet
                    open
                    onOpenChange={(open) => !open && setSheetFor(null)}
                    title={
                        <span className="flex items-baseline gap-[1ch]">
                            <span aria-hidden>{sheetFor.type === 'text' ? '#' : '♪'}</span>
                            <span className="min-w-0">
                                <span className="petal-content block truncate text-fg">
                                    {sheetFor.name}
                                </span>
                                {sheetFor.topic && (
                                    <span className="petal-content block truncate text-[0.9em] font-normal text-dim">
                                        {sheetFor.topic}
                                    </span>
                                )}
                            </span>
                        </span>
                    }
                    groups={channelGroups(sheetFor)}
                />
            )}
            {dialog?.kind === 'edit-channel' && (
                <EditChannelDialog
                    open
                    onOpenChange={close}
                    channel={dialog.channel}
                    initial={dialog.initial}
                    onEditRoles={
                        perms.can('manageRoles')
                            ? () => setDialog({ kind: 'settings', tab: 'roles' })
                            : undefined
                    }
                />
            )}
        </>
    );
}

function ChannelRow({
    channel,
    unread,
    mentions,
    sortable,
    handle,
    editable,
    onEdit,
    onOpen,
    onLongPress,
    children,
}: {
    channel: Channel;
    unread: boolean;
    mentions: number;
    sortable: boolean;
    handle: boolean;
    editable: boolean;
    onEdit(): void;
    onOpen?(): void;
    onLongPress?(): void;
    children?: ReactNode;
}) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
        id: channel.id,
        disabled: !sortable,
    });
    const press = useLongPress(onLongPress);
    const drag = sortable ? { ...attributes, ...listeners } : {};
    return (
        <div
            ref={setNodeRef}
            style={{ transform: CSS.Translate.toString(transform), transition }}
            className={cn('relative', isDragging && 'z-10')}
            {...(handle ? {} : drag)}
            aria-roledescription={sortable && !handle ? s.channel.sortable : undefined}
        >
            <Link
                {...press}
                inert={handle}
                to="/servers/$serverId/$channelId"
                params={{ serverId: channel.serverId, channelId: channel.id }}
                className={cn(
                    rowClass,
                    onLongPress && 'select-none [-webkit-touch-callout:none]',
                    isDragging && 'bg-select text-fg outline outline-1 outline-accent',
                )}
                activeProps={{ className: activeRowClass }}
                onClick={(e) => {
                    // The capture listener cancels the click that ends a drag; modified clicks open elsewhere.
                    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
                    onOpen?.();
                }}
            >
                <span aria-hidden className="w-[1ch] text-accent">
                    {channel.type === 'text' ? '#' : '♪'}
                </span>
                <span
                    className={cn('petal-content flex-1 truncate', unread && 'font-bold text-fg')}
                >
                    {channel.name}
                </span>
                {mentions > 0 ? (
                    <span
                        className="rounded-[3px] bg-accent px-[0.5ch] text-accent-ink"
                        aria-label={s.activity.mentions(mentions)}
                    >
                        @{mentions}
                    </span>
                ) : (
                    unread && (
                        <span className="text-accent" aria-label={s.activity.unread}>
                            •
                        </span>
                    )
                )}
                {editable && (
                    <span
                        role="button"
                        tabIndex={0}
                        aria-label={s.channel.edit(channel.name)}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            onEdit();
                        }}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                e.stopPropagation();
                                onEdit();
                            }
                        }}
                        className="px-[0.5ch] text-dim petal-reveal opacity-0 group-hover:opacity-100 hover:text-fg focus:opacity-100"
                    >
                        ⚙
                    </span>
                )}
            </Link>
            {handle && (
                <button
                    type="button"
                    {...drag}
                    aria-label={s.reorder.handle(channel.name)}
                    className="absolute inset-y-0 right-0 grid w-[48px] touch-none place-items-center text-dim outline-none focus-visible:text-accent"
                >
                    <span aria-hidden>≡</span>
                </button>
            )}
            {children}
        </div>
    );
}

function VoiceParticipant({
    serverId,
    channelId,
    participant: p,
    person,
    isMe,
    phone,
}: {
    serverId: string;
    channelId: string;
    participant: Participant;
    person: Person | null;
    isMe: boolean;
    phone: boolean;
}) {
    const services = useServices();
    const router = useRouter();
    const row = useRef<HTMLDivElement>(null);
    useSpeaking(row, p.userId, { muted: p.muted, self: isMe });
    const name = person?.name ?? null;
    const moderation = useModerationActions(serverId, channelId, p);
    const [sheet, setSheet] = useState(false);
    const [profile, setProfile] = useState(false);
    const press = useLongPress(phone && person && !isMe ? () => setSheet(true) : undefined);
    const groups: Action[][] = person
        ? [
              [
                  {
                      key: 'profile',
                      icon: '@',
                      label: sm.viewProfile,
                      onSelect: () => setProfile(true),
                  },
                  {
                      key: 'message',
                      icon: '✉',
                      label: strings.servers.members.sendMessage,
                      onSelect: () => void openDm(services, router, [p.userId]),
                  },
              ],
              ...moderation,
          ]
        : [];
    return (
        <div
            ref={row}
            {...press}
            className={cn(
                'petal-voice-row group flex animate-slide-in items-center gap-[1ch] py-[calc(var(--row-pad)/2)] pr-[1ch] pl-[3ch] text-dim',
                phone && 'select-none [-webkit-touch-callout:none] active:bg-select',
            )}
        >
            <Avatar
                name={name ?? s.channel.someone}
                src={services.api.assetUrl(person?.image ?? null)}
                size={phone ? 24 : 16}
                className="ring-ok ring-offset-1 ring-offset-bg transition-shadow duration-200 group-data-[speaking]:ring-2"
            />
            <span
                className={cn(
                    'min-w-0 flex-1 truncate',
                    name && 'petal-content',
                    nameColor(p.userId, isMe),
                )}
            >
                {name ?? s.channel.someone}
            </span>
            {p.serverMuted || p.serverDeafened ? (
                <Icon
                    boxed
                    name={p.serverDeafened ? 'headphones' : 'mic'}
                    off
                    label={p.serverDeafened ? sm.serverDeafened : sm.serverMuted}
                    className="text-warn"
                />
            ) : (
                (p.deafened || p.muted) && (
                    <Icon
                        name={p.deafened ? 'headphones' : 'mic'}
                        off
                        label={p.deafened ? tile.deafened : tile.muted}
                        className="text-err"
                    />
                )
            )}
            {p.camera && <Icon name="camera" label={strings.voice.bar.camera} />}
            {p.screen && <Icon name="screen" label={tile.screen} />}
            {!phone && (
                <ModerationMenu
                    serverId={serverId}
                    channelId={channelId}
                    participant={p}
                    name={name ?? s.channel.someone}
                    className="petal-reveal opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100"
                />
            )}
            {person && sheet && (
                <ActionSheet
                    open
                    onOpenChange={setSheet}
                    title={<Content>{person.name}</Content>}
                    groups={groups}
                />
            )}
            {person && (
                <Sheet
                    open={profile}
                    onOpenChange={setProfile}
                    title={<Content>{person.name}</Content>}
                >
                    <div className="px-[2ch] pb-2">
                        <ProfileCard person={person} />
                    </div>
                </Sheet>
            )}
        </div>
    );
}
