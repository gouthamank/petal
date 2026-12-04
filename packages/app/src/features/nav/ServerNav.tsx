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
    RowMore,
    Sheet,
    type Action,
} from '@petal/ui';
import { strings } from '@petal/strings';
import { joinVoice } from '#app/voice/controller';
import { participants, voice } from '#app/voice/store';
import { VolumeControls } from '#app/features/voice/VolumeControls';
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
import { EditChannelDialog } from '#app/features/servers/dialogs/EditChannelDialog';
import { usePermissions } from '#app/features/servers/useServer';
import { useChannelMenu } from '#app/features/servers/useChannelMenu';
import { reorderingServer, useServerMenu } from './useServerMenu';
import { RootBack } from '#app/features/shell/PhoneBack';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { useMe } from '#app/features/shell/useMe';
import { useLongPress } from '#app/lib/longPress';
import { sidePanel } from '#app/lib/panels';
import { Content } from '#app/lib/rich';
import { openDm } from '#app/features/dms/openDm';
import { ProfileCard, type Person } from '#app/features/profile/UserName';
import { activeRowClass, rowClass, SectionHead } from './NavPane';
import { ServerSwitcher } from './ServerSwitcher';

const s = strings.nav;
const sm = strings.voice.moderation;
const tile = strings.voice.tile;
const touchIcon = '-mr-[1ch] h-[44px] w-[44px]';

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
    const [editing, setEditing] = useState<Channel | null>(null);
    const phone = useMediaQuery(PHONE);
    const manage = perms.can('manageChannels');
    const reorderFor = reorderingServer.use();
    // Kept in a store, not state: the screen can be rebuilt while it opens and must stay in the mode.
    const reordering = manage && reorderFor === server.id;
    const setReordering = (on: boolean) => reorderingServer.set(on ? server.id : null);
    // Dragging would fight scrolling on a touch screen; phones drag by a handle in reorder mode instead.
    const sortable = manage && (!phone || reordering);
    const [sheetFor, setSheetFor] = useState<Channel | null>(null);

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

    const menu = useServerMenu({ onReorder: () => setReordering(true) });

    const serverMenu = (
        <ActionMenu
            title={menu.title}
            groups={menu.groups}
            trigger={
                <IconButton label={s.server.menu} className={cn(phone && touchIcon)}>
                    ⋯
                </IconButton>
            }
        />
    );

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
                onEdit={() => setEditing(channel)}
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
                                onClick={() => menu.createChannel(type)}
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
                            className="-mr-[1ch] min-h-[44px] rounded-box px-[1ch] font-bold text-accent outline-none hover:bg-bg-2 focus-visible:bg-select"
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
                        <RootBack />
                        <Avatar name={server.name} src={api.assetUrl(server.icon)} size={24} />
                        <h1 className="petal-content min-w-0 flex-1 truncate font-bold">
                            {server.name}
                        </h1>
                        {serverMenu}
                    </header>
                    {perms.can('createInvites') && (
                        <button
                            type="button"
                            onClick={menu.invite}
                            className="mx-[2ch] mt-3 flex min-h-[48px] w-[calc(100%-4ch)] items-center gap-[1ch] rounded-box border border-dashed border-line px-[1.5ch] text-left text-accent outline-none hover:bg-bg-2 focus-visible:border-accent"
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

            {menu.dialogs}
            {sheetFor && (
                <ChannelSheet
                    channel={sheetFor}
                    onDone={() => setSheetFor(null)}
                    onEditRoles={
                        perms.can('manageRoles') ? () => menu.openSettings('roles') : undefined
                    }
                />
            )}
            {editing && (
                <EditChannelDialog
                    open
                    onOpenChange={(open) => !open && setEditing(null)}
                    channel={editing}
                    onEditRoles={
                        perms.can('manageRoles') ? () => menu.openSettings('roles') : undefined
                    }
                />
            )}
        </>
    );
}

// Stays mounted after its sheet closes, so a dialog opened from it can finish.
function ChannelSheet({
    channel,
    onDone,
    onEditRoles,
}: {
    channel: Channel;
    onDone(): void;
    onEditRoles?(): void;
}) {
    const navigate = useNavigate();
    const [open, setOpen] = useState(true);
    const channelMenu = useChannelMenu(channel, {
        onPage: false,
        onEditRoles,
        onMembers: () => {
            sidePanel.set(true);
            void navigate({
                to: '/servers/$serverId/$channelId',
                params: { serverId: channel.serverId, channelId: channel.id },
            });
        },
    });
    useEffect(() => {
        if (!open && !channelMenu.busy) onDone();
    }, [open, channelMenu.busy, onDone]);
    return (
        <>
            <ActionSheet
                open={open}
                onOpenChange={setOpen}
                title={channelMenu.title}
                groups={channelMenu.groups}
            />
            {channelMenu.dialog}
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
                {onLongPress && !handle && (
                    <RowMore label={s.channel.actionsFor(channel.name)} onOpen={onLongPress} />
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
    const local = voice.use();
    // Your own row, when the call is on another client of yours.
    const elsewhere = isMe && !(local.channelId === channelId && local.status !== 'idle');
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
                elsewhere && 'opacity-50',
                phone && 'select-none [-webkit-touch-callout:none] hover:bg-bg-2 active:bg-select',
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
            {phone && person && !isMe && (
                <RowMore
                    label={strings.servers.members.actionsFor(person.name)}
                    onOpen={() => setSheet(true)}
                />
            )}
            {person && sheet && (
                <ActionSheet
                    open
                    onOpenChange={setSheet}
                    title={<Content>{person.name}</Content>}
                    groups={groups}
                >
                    <VolumeControls userId={p.userId} channelId={channelId} name={person.name} />
                </ActionSheet>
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
