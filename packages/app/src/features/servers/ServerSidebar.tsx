import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { ChevronDown, Hash, LogOut, Plus, Settings, Trash2, UserPlus, Volume2 } from 'lucide-react';
import { can, type Channel, type ChannelType } from '@petal/protocol';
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
import { Sidebar } from '../shell/Sidebar';
import { CreateChannelDialog } from './dialogs/CreateChannelDialog';
import { EditChannelDialog } from './dialogs/EditChannelDialog';
import { InviteDialog } from './dialogs/InviteDialog';
import { LeaveServerDialog } from './dialogs/LeaveServerDialog';
import { ServerSettingsDialog } from './dialogs/ServerSettingsDialog';
import { useServer } from './useServer';

type DialogState =
    | { kind: 'invite' }
    | { kind: 'settings'; tab: 'general' | 'invites' | 'danger' }
    | { kind: 'leave' }
    | { kind: 'create-channel'; type: ChannelType }
    | { kind: 'edit-channel'; channel: Channel }
    | null;

export function ServerSidebar() {
    const { server, role, channels } = useServer();
    const [dialog, setDialog] = useState<DialogState>(null);
    const close = (open: boolean) => !open && setDialog(null);
    const manage = can(role, 'channel:manage');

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
                <div className="flex flex-col gap-0.5">
                    {list.map((channel) => (
                        <ChannelLink
                            key={channel.id}
                            channel={channel}
                            canEdit={manage}
                            onEdit={() => setDialog({ kind: 'edit-channel', channel })}
                        />
                    ))}
                </div>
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
    canEdit,
    onEdit,
}: {
    channel: Channel;
    canEdit: boolean;
    onEdit(): void;
}) {
    const Icon = channel.type === 'text' ? Hash : Volume2;
    return (
        <Link
            to="/servers/$serverId/$channelId"
            params={{ serverId: channel.serverId, channelId: channel.id }}
            className="group flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-muted hover:bg-surface-2 hover:text-ink"
            activeProps={{ className: 'bg-surface-2 !text-ink font-medium' }}
        >
            <Icon size={16} className="shrink-0 opacity-70" />
            <span className="flex-1 truncate">{channel.name}</span>
            {canEdit && (
                <span
                    role="button"
                    tabIndex={0}
                    aria-label={`Edit ${channel.name}`}
                    onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onEdit();
                    }}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                            e.preventDefault();
                            onEdit();
                        }
                    }}
                    className={cn(
                        'rounded p-0.5 opacity-0 group-hover:opacity-100 hover:text-ink focus:opacity-100',
                    )}
                >
                    <Settings size={14} />
                </span>
            )}
        </Link>
    );
}
