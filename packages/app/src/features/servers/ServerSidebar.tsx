import { useEffect, useRef, useState } from 'react';
import { Link } from '@tanstack/react-router';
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
    ChevronDown,
    Hash,
    LogOut,
    Plus,
    Settings,
    SquarePen,
    Trash2,
    UserPlus,
    Volume2,
} from 'lucide-react';
import { can, type Channel, type ChannelType, type ServerDetail } from '@petal/protocol';
import {
    cn,
    IconButton,
    Menu,
    MenuContent,
    MenuItem,
    MenuSeparator,
    MenuTrigger,
    Tooltip,
} from '@petal/ui';
import { moveChannel } from '../../lib/channels';
import { errorMessage } from '../../lib/errors';
import { keys, membersQuery } from '../../lib/queries';
import { useServices } from '../../lib/services';
import { toast } from '../../lib/toast';
import { Sidebar } from '../shell/Sidebar';
import { useMe } from '../shell/useMe';
import { CreateChannelDialog } from './dialogs/CreateChannelDialog';
import { EditChannelDialog } from './dialogs/EditChannelDialog';
import { InviteDialog } from './dialogs/InviteDialog';
import { LeaveServerDialog } from './dialogs/LeaveServerDialog';
import { NicknameDialog } from './dialogs/NicknameDialog';
import { ServerSettingsDialog } from './dialogs/ServerSettingsDialog';
import { useServer } from './useServer';

type DialogState =
    | { kind: 'invite' }
    | { kind: 'settings'; tab: 'general' | 'invites' | 'danger' }
    | { kind: 'leave' }
    | { kind: 'profile' }
    | { kind: 'create-channel'; type: ChannelType }
    | { kind: 'edit-channel'; channel: Channel }
    | null;

export function ServerSidebar() {
    const { api, queryClient } = useServices();
    const { server, role, channels } = useServer();
    const me = useMe();
    const myMember = useQuery(membersQuery(api, server.id)).data?.find((m) => m.userId === me.id);
    const [dialog, setDialog] = useState<DialogState>(null);
    const close = (open: boolean) => !open && setDialog(null);
    const manage = can(role, 'channel:manage');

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
            toast(errorMessage(err), 'error');
        }
    };

    const header = (
        <Menu>
            <MenuTrigger className="flex h-full w-full items-center justify-between px-4 text-sm font-semibold outline-none hover:bg-surface-2 data-[state=open]:bg-surface-2">
                <span className="truncate">{server.name}</span>
                <ChevronDown size={16} className="shrink-0 text-muted" />
            </MenuTrigger>
            <MenuContent className="w-56">
                <MenuItem
                    icon={<UserPlus size={15} />}
                    onSelect={() => setDialog({ kind: 'invite' })}
                >
                    Invite people
                </MenuItem>
                <MenuItem
                    icon={<SquarePen size={15} />}
                    onSelect={() => setDialog({ kind: 'profile' })}
                >
                    Edit server profile
                </MenuItem>
                {can(role, 'server:manage') && (
                    <MenuItem
                        icon={<Settings size={15} />}
                        onSelect={() => setDialog({ kind: 'settings', tab: 'general' })}
                    >
                        Server settings
                    </MenuItem>
                )}
                {manage && (
                    <MenuItem
                        icon={<Plus size={15} />}
                        onSelect={() => setDialog({ kind: 'create-channel', type: 'text' })}
                    >
                        Create channel
                    </MenuItem>
                )}
                <MenuSeparator />
                {role === 'owner' ? (
                    <MenuItem
                        tone="danger"
                        icon={<Trash2 size={15} />}
                        onSelect={() => setDialog({ kind: 'settings', tab: 'danger' })}
                    >
                        Delete server
                    </MenuItem>
                ) : (
                    <MenuItem
                        tone="danger"
                        icon={<LogOut size={15} />}
                        onSelect={() => setDialog({ kind: 'leave' })}
                    >
                        Leave server
                    </MenuItem>
                )}
            </MenuContent>
        </Menu>
    );

    const section = (type: ChannelType, label: string) => {
        const list = channels.filter((c) => c.type === type);
        const items = list.map((channel) => (
            <ChannelLink
                key={channel.id}
                channel={channel}
                sortable={manage}
                onEdit={() => setDialog({ kind: 'edit-channel', channel })}
            />
        ));
        return (
            <div className="mb-4">
                <div className="group flex items-center justify-between px-2 pb-1">
                    <span className="text-[11px] font-semibold tracking-wide text-muted uppercase">
                        {label}
                    </span>
                    {manage && (
                        <Tooltip content={`Create ${type} channel`}>
                            <IconButton
                                label={`Create ${type} channel`}
                                className="h-5 w-5"
                                onClick={() => setDialog({ kind: 'create-channel', type })}
                            >
                                <Plus size={14} />
                            </IconButton>
                        </Tooltip>
                    )}
                </div>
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
                            <div className="flex flex-col gap-0.5">{items}</div>
                        </SortableContext>
                    </DndContext>
                ) : (
                    <div className="flex flex-col gap-0.5">{items}</div>
                )}
            </div>
        );
    };

    return (
        <Sidebar header={header}>
            {section('text', 'Text channels')}
            {section('voice', 'Voice channels')}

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
            <NicknameDialog
                open={dialog?.kind === 'profile'}
                onOpenChange={close}
                serverId={server.id}
                member={{ userId: me.id, name: me.name, nickname: myMember?.nickname ?? null }}
                self
            />
            <CreateChannelDialog
                open={dialog?.kind === 'create-channel'}
                onOpenChange={close}
                serverId={server.id}
                initialType={dialog?.kind === 'create-channel' ? dialog.type : 'text'}
            />
            {dialog?.kind === 'edit-channel' && (
                <EditChannelDialog open onOpenChange={close} channel={dialog.channel} />
            )}
        </Sidebar>
    );
}

function ChannelLink({
    channel,
    sortable,
    onEdit,
}: {
    channel: Channel;
    sortable: boolean;
    onEdit(): void;
}) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
        id: channel.id,
        disabled: !sortable,
    });
    const Icon = channel.type === 'text' ? Hash : Volume2;
    return (
        <div
            ref={setNodeRef}
            style={{ transform: CSS.Translate.toString(transform), transition }}
            className={cn('relative', isDragging && 'z-10 opacity-80')}
            {...(sortable ? { ...attributes, ...listeners } : {})}
            aria-roledescription={sortable ? 'sortable channel' : undefined}
        >
            <Link
                to="/servers/$serverId/$channelId"
                params={{ serverId: channel.serverId, channelId: channel.id }}
                className={cn(
                    'group flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-muted hover:bg-surface-2 hover:text-ink',
                    isDragging && 'bg-surface-2 shadow-md',
                )}
                activeProps={{ className: 'bg-surface-2 !text-ink font-medium' }}
            >
                <Icon size={16} className="shrink-0 opacity-70" />
                <span className="flex-1 truncate">{channel.name}</span>
                {sortable && (
                    <span
                        role="button"
                        tabIndex={0}
                        aria-label={`Edit ${channel.name}`}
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
                        className="rounded p-0.5 opacity-0 group-hover:opacity-100 hover:text-ink focus:opacity-100"
                    >
                        <Settings size={14} />
                    </span>
                )}
            </Link>
        </div>
    );
}
