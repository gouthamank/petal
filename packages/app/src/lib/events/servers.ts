import { strings } from '@petal/strings';
import type { Member, ServerDetail, ServerSummary } from '@petal/protocol';
import { sortChannels, upsertBy } from '#app/lib/channels';
import { keys } from '#app/lib/queries';
import { flash } from '#app/lib/status';
import { named } from '#app/lib/rich';
import { removeFriend, upsertFriend } from '#app/lib/friends';
import type { EventContext } from './context';

const s = strings.alerts;

export function registerServerEvents(ctx: EventContext) {
    const { socket, qc, router, meId, updateDetail, updateList, params } = ctx;
    socket.on('friend:upserted', (friend) => upsertFriend(qc, friend));
    socket.on('friend:removed', ({ userId }) => removeFriend(qc, userId));

    socket.on('server:joined', (summary) =>
        updateList((list) => upsertBy(list, summary, (s) => s.id)),
    );

    socket.on('server:updated', (server) => {
        updateList((list) => list.map((s) => (s.id === server.id ? { ...s, ...server } : s)));
        updateDetail(server.id, (d) => ({ ...d, server }));
    });

    socket.on('server:removed', ({ serverId, reason }) => {
        const name = qc
            .getQueryData<ServerSummary[]>(keys.servers)
            ?.find((s) => s.id === serverId)?.name;
        updateList((list) => list.filter((s) => s.id !== serverId));
        qc.removeQueries({ queryKey: keys.server(serverId) });
        qc.removeQueries({ queryKey: keys.members(serverId) });
        if (params().serverId === serverId) {
            void router.navigate({ to: '/' });
            if (reason !== 'left' && name)
                flash(named(s.removed[reason], { server: name }), 'error');
        }
    });

    socket.on('channel:upserted', (channel) =>
        updateDetail(channel.serverId, (d) => ({
            ...d,
            channels: sortChannels(upsertBy(d.channels, channel, (c) => c.id)),
        })),
    );

    socket.on('channel:deleted', ({ serverId, channelId }) => {
        updateDetail(serverId, (d) => ({
            ...d,
            channels: d.channels.filter((c) => c.id !== channelId),
        }));
        if (params().channelId === channelId) {
            void router.navigate({ to: '/servers/$serverId', params: { serverId } });
        }
    });

    socket.on('channels:reordered', ({ serverId, channels }) =>
        updateDetail(serverId, (d) => ({ ...d, channels: sortChannels(channels) })),
    );

    socket.on('member:upserted', ({ serverId, member }) => {
        qc.setQueryData<Member[]>(keys.members(serverId), (list) =>
            list ? upsertBy(list, member, (m) => m.userId) : list,
        );
        if (member.userId === meId) void qc.invalidateQueries({ queryKey: keys.server(serverId) });
    });

    socket.on('server:refresh', async ({ serverId }) => {
        await Promise.all([
            qc.invalidateQueries({ queryKey: keys.server(serverId) }),
            qc.invalidateQueries({ queryKey: keys.members(serverId) }),
        ]);
        const { serverId: here, channelId } = params();
        const channels = qc.getQueryData<ServerDetail>(keys.server(serverId))?.channels;
        if (here === serverId && channelId && channels && !channels.some((c) => c.id === channelId))
            void router.navigate({ to: '/servers/$serverId', params: { serverId } });
    });

    socket.on('member:removed', ({ serverId, userId }) =>
        qc.setQueryData<Member[]>(keys.members(serverId), (list) =>
            list?.filter((m) => m.userId !== userId),
        ),
    );
}
