import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useParams } from '@tanstack/react-router';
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
    Avatar,
    cn,
    IconButton,
    Menu,
    MenuContent,
    MenuItem,
    MenuSeparator,
    MenuTrigger,
    nameColor,
} from '@petal/ui';
import { strings } from '@petal/strings';
import { joinVoice } from '#app/voice/controller';
import { participants, voice } from '#app/voice/store';
import { useRealtime } from '#app/lib/realtime';
import { ModerationMenu } from '#app/features/voice/ModerationMenu';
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
import { useMe } from '#app/features/shell/useMe';
import { activeRowClass, rowClass, SectionHead } from './NavPane';
import { ServerSwitcher } from './ServerSwitcher';

const s = strings.nav;
const sm = strings.voice.moderation;

type DialogState =
    | { kind: 'invite' }
    | { kind: 'settings'; tab: SettingsTab }
    | { kind: 'leave' }
    | { kind: 'create-channel'; type: ChannelType }
    | { kind: 'edit-channel'; channel: Channel }
    | null;

export function ServerNav() {
    const { api, queryClient } = useServices();
    const perms = usePermissions();
    const { server, channels } = perms.detail;
    const me = useMe();
    const reads = useQuery(readsQuery(api, server.id)).data;
    const voiceHere = participants.use();
    const { socket } = useRealtime();
    const memberById = new Map(
        (useQuery(membersQuery(api, server.id)).data ?? []).map((m) => [m.userId, m]),
    );
    const { channelId: activeId } = useParams({ strict: false });
    const [dialog, setDialog] = useState<DialogState>(null);
    const close = (open: boolean) => !open && setDialog(null);
    const manage = perms.can('manageChannels');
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

    const serverMenu = (
        <Menu>
            <MenuTrigger asChild>
                <IconButton label={s.server.menu}>⋯</IconButton>
            </MenuTrigger>
            <MenuContent align="end">
                {perms.can('createInvites') && (
                    <MenuItem
                        icon={<span aria-hidden>+</span>}
                        onSelect={() => setDialog({ kind: 'invite' })}
                    >
                        {s.server.invite}
                    </MenuItem>
                )}
                {settings && (
                    <MenuItem
                        icon={<span aria-hidden>⚙</span>}
                        onSelect={() => setDialog({ kind: 'settings', tab: 'general' })}
                    >
                        {s.server.settings}
                    </MenuItem>
                )}
                {manage && (
                    <MenuItem
                        icon={<span aria-hidden>#</span>}
                        onSelect={() => setDialog({ kind: 'create-channel', type: 'text' })}
                    >
                        {s.server.createChannel}
                    </MenuItem>
                )}
                <MenuSeparator />
                {perms.owner ? (
                    <MenuItem
                        tone="danger"
                        icon={<span aria-hidden>✗</span>}
                        onSelect={() => setDialog({ kind: 'settings', tab: 'danger' })}
                    >
                        {s.server.delete}
                    </MenuItem>
                ) : (
                    <MenuItem
                        tone="danger"
                        icon={<span aria-hidden>←</span>}
                        onSelect={() => setDialog({ kind: 'leave' })}
                    >
                        {s.server.leave}
                    </MenuItem>
                )}
            </MenuContent>
        </Menu>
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
                sortable={manage}
                editable={can(perms.channel(channel.id), 'manageChannels')}
                onEdit={() => setDialog({ kind: 'edit-channel', channel })}
                onOpen={channel.type === 'voice' ? () => joinIfEmpty(channel.id) : undefined}
            >
                {channel.type === 'voice' &&
                    (voiceHere[channel.id] ?? []).map((p) => {
                        const member = memberById.get(p.userId);
                        return (
                            <VoiceParticipant
                                key={p.userId}
                                serverId={server.id}
                                channelId={channel.id}
                                participant={p}
                                name={member?.name ?? null}
                                image={member?.image ?? null}
                                isMe={p.userId === me.id}
                            />
                        );
                    })}
            </ChannelRow>
        ));
        return (
            <>
                <SectionHead
                    aside={
                        manage && (
                            <IconButton
                                label={s.server.createOfType[type]}
                                onClick={() => setDialog({ kind: 'create-channel', type })}
                            >
                                +
                            </IconButton>
                        )
                    }
                >
                    {s.server.sections[type]}
                </SectionHead>
                {manage ? (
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
            <ServerSwitcher aside={serverMenu} />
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
            {dialog?.kind === 'edit-channel' && (
                <EditChannelDialog
                    open
                    onOpenChange={close}
                    channel={dialog.channel}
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
    editable,
    onEdit,
    onOpen,
    children,
}: {
    channel: Channel;
    unread: boolean;
    mentions: number;
    sortable: boolean;
    editable: boolean;
    onEdit(): void;
    onOpen?(): void;
    children?: ReactNode;
}) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
        id: channel.id,
        disabled: !sortable,
    });
    return (
        <div
            ref={setNodeRef}
            style={{ transform: CSS.Translate.toString(transform), transition }}
            className={cn('relative', isDragging && 'z-10')}
            {...(sortable ? { ...attributes, ...listeners } : {})}
            aria-roledescription={sortable ? s.channel.sortable : undefined}
        >
            <Link
                to="/servers/$serverId/$channelId"
                params={{ serverId: channel.serverId, channelId: channel.id }}
                className={cn(
                    rowClass,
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
            {children}
        </div>
    );
}

function VoiceParticipant({
    serverId,
    channelId,
    participant: p,
    name,
    image,
    isMe,
}: {
    serverId: string;
    channelId: string;
    participant: Participant;
    name: string | null;
    image: string | null;
    isMe: boolean;
}) {
    const { api } = useServices();
    const row = useRef<HTMLDivElement>(null);
    useSpeaking(row, p.userId, { muted: p.muted, self: isMe });
    return (
        <div
            ref={row}
            className="group flex animate-slide-in items-center gap-[1ch] py-[calc(var(--row-pad)/2)] pr-[1ch] pl-[3ch] text-dim"
        >
            <Avatar
                name={name ?? s.channel.someone}
                src={api.assetUrl(image)}
                size={16}
                className="ring-ok ring-offset-1 ring-offset-bg transition-shadow duration-200 group-data-[speaking]:ring-2"
            />
            <span className={cn('truncate', name && 'petal-content', nameColor(p.userId, isMe))}>
                {name ?? s.channel.someone}
            </span>
            {p.serverMuted || p.serverDeafened ? (
                <span
                    role="img"
                    aria-label={p.serverDeafened ? sm.serverDeafened : sm.serverMuted}
                    title={p.serverDeafened ? sm.serverDeafened : sm.serverMuted}
                    className="ml-auto text-warn"
                >
                    {p.serverDeafened ? '⊗d' : '⊗'}
                </span>
            ) : (
                <span className="ml-auto text-err">{p.deafened ? '⊘d' : p.muted ? '⊘' : ''}</span>
            )}
            {p.camera && <span>▣</span>}
            {p.screen && <span>⧉</span>}
            <ModerationMenu
                serverId={serverId}
                channelId={channelId}
                participant={p}
                name={name ?? s.channel.someone}
                className="petal-reveal opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100"
            />
        </div>
    );
}
