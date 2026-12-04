import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Channel, PublicConfig } from '@petal/protocol';
import { strings } from '@petal/strings';
import type { Action } from '@petal/ui';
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
