import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Channel, PublicConfig } from '@petal/protocol';
import { strings } from '@petal/strings';
import { Icon, type Action } from '@petal/ui';
import { errorMessage } from '#app/lib/errors';
import { noteRead, readsQuery } from '#app/lib/reads';
import { useRealtime } from '#app/lib/realtime';
import { useServices } from '#app/lib/services';
import { emitAck } from '#app/lib/socket';
import { flash } from '#app/lib/status';

export const actions = (...items: Array<Action | false | undefined>): Action[] =>
    items.filter((a): a is Action => !!a);

export function useMarkRead(serverId: string) {
    const { api } = useServices();
    const qc = useQueryClient();
    const { socket } = useRealtime();
    const reads = useQuery(readsQuery(api, serverId)).data;
    return (channelIds: string[]) => {
        for (const id of channelIds) {
            const last = reads?.find((r) => r.channelId === id)?.lastMessageId;
            if (!last) continue;
            noteRead(qc, id, last);
            if (socket) void emitAck(socket, 'channel:read', { channelId: id, messageId: last });
        }
    };
}

export function useCopyChannelLink() {
    const { api } = useServices();
    return async (channel: Channel) => {
        try {
            const config = await api.get<PublicConfig>('/api/config');
            await navigator.clipboard.writeText(
                `${config.appUrl}/servers/${channel.serverId}/${channel.id}`,
            );
            flash(strings.nav.channel.linkCopied, 'success');
        } catch (err) {
            flash(errorMessage(err), 'error');
        }
    };
}

export type ChannelEdit = 'overview' | 'permissions' | 'delete';

// The channel sheet, from a long-press on the server screen or ⋯ in a channel's header.
export function channelActions(o: {
    unread: boolean;
    editable: boolean;
    markRead(): void;
    copyLink(): void;
    edit(initial: ChannelEdit): void;
    members?: { count: number | undefined; open(): void };
}): Action[][] {
    const s = strings.nav;
    return [
        actions(
            o.members && {
                key: 'members',
                icon: '&',
                label: s.server.members,
                hint: o.members.count,
                onSelect: o.members.open,
            },
            o.unread && {
                key: 'read',
                icon: <Icon name="check" />,
                label: s.channel.markRead,
                onSelect: o.markRead,
            },
            {
                key: 'copy',
                icon: <Icon name="link" />,
                label: s.channel.copyLink,
                onSelect: o.copyLink,
            },
            o.editable && {
                key: 'edit',
                icon: '⚙',
                label: s.channel.editChannel,
                onSelect: () => o.edit('overview'),
            },
            o.editable && {
                key: 'permissions',
                icon: '◎',
                label: s.channel.permissions,
                onSelect: () => o.edit('permissions'),
            },
        ),
        actions(
            o.editable && {
                key: 'delete',
                icon: <Icon name="cross" />,
                tone: 'danger',
                label: s.channel.delete,
                onSelect: () => o.edit('delete'),
            },
        ),
    ];
}
