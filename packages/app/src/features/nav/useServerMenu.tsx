import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import type { ChannelType } from '@petal/protocol';
import { strings } from '@petal/strings';
import { Avatar, Icon, type Action } from '@petal/ui';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { sidePanel } from '#app/lib/panels';
import { membersQuery } from '#app/lib/queries';
import { isUnread, readsQuery } from '#app/lib/reads';
import { useServices } from '#app/lib/services';
import { createStore } from '#app/lib/store';
import { CreateChannelDialog } from '#app/features/servers/dialogs/CreateChannelDialog';
import { InviteDialog } from '#app/features/servers/dialogs/InviteDialog';
import { LeaveServerDialog } from '#app/features/servers/dialogs/LeaveServerDialog';
import {
    ServerSettingsDialog,
    type SettingsTab,
} from '#app/features/servers/dialogs/ServerSettingsDialog';
import { usePermissions } from '#app/features/servers/useServer';
import { actions, useMarkRead } from './serverActions';

const s = strings.nav;

// The server whose channel list is in reorder mode, set from its ⋯ menu or a long-press in the root list.
export const reorderingServer = createStore<string | null>(null);

type Dialog =
    | { kind: 'invite' }
    | { kind: 'settings'; tab: SettingsTab }
    | { kind: 'leave' }
    | { kind: 'create-channel'; type: ChannelType }
    | null;

// The ⋯ server menu: the same actions from the server screen and from a long-press in the root list.
export function useServerMenu({ onReorder }: { onReorder(): void }) {
    const { api } = useServices();
    const perms = usePermissions();
    const { server, channels } = perms.detail;
    const phone = useMediaQuery(PHONE);
    const navigate = useNavigate();
    const members = useQuery(membersQuery(api, server.id)).data;
    const reads = useQuery(readsQuery(api, server.id)).data;
    const markRead = useMarkRead(server.id);
    const [dialog, setDialog] = useState<Dialog>(null);
    const close = (open: boolean) => !open && setDialog(null);
    const manage = perms.can('manageChannels');
    const settings =
        perms.can('manageServer') || perms.can('manageRoles') || perms.can('manageInvites');
    const unreadIds = channels
        .filter((c) => isUnread(reads?.find((r) => r.channelId === c.id)))
        .map((c) => c.id);
    const firstText = channels.find((c) => c.type === 'text');

    const groups: Action[][] = [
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
                    onSelect: onReorder,
                },
            unreadIds.length > 0 && {
                key: 'read',
                icon: <Icon name="check" />,
                label: s.server.markAllRead,
                onSelect: () => markRead(unreadIds),
            },
        ),
        [
            perms.owner
                ? {
                      key: 'delete',
                      icon: <Icon name="cross" />,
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

    const title = (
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
    );

    const dialogs = (
        <>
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
        </>
    );

    return {
        groups,
        title,
        dialogs,
        busy: dialog !== null,
        invite: () => setDialog({ kind: 'invite' }),
        createChannel: (type: ChannelType) => setDialog({ kind: 'create-channel', type }),
        openSettings: (tab: SettingsTab) => setDialog({ kind: 'settings', tab }),
    };
}
