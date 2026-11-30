import type { AppServer } from './register';

export const rooms = {
    user: (id: string) => `user:${id}`,
    server: (id: string) => `server:${id}`,
    channel: (id: string) => `channel:${id}`,
    voice: (channelId: string) => `voice:${channelId}`,
};

export function createRealtime(io: AppServer) {
    return {
        to: (audience: string[]) => io.to(audience),
        toUser: (userId: string) => io.to(rooms.user(userId)),
        toUsers: (userIds: string[]) => io.to(userIds.map(rooms.user)),
        toServer: (serverId: string) => io.to(rooms.server(serverId)),
        subscribe: (userId: string, serverId: string, channelIds: string[]) =>
            io
                .in(rooms.user(userId))
                .socketsJoin([rooms.server(serverId), ...channelIds.map(rooms.channel)]),
        unsubscribe: (userId: string, serverId: string, channelIds: string[]) =>
            io
                .in(rooms.user(userId))
                .socketsLeave([rooms.server(serverId), ...channelIds.map(rooms.channel)]),
        syncChannels(channelIds: string[], members: Map<string, Record<string, number>>) {
            for (const [userId, perms] of members) {
                const visible = channelIds.filter((id) => perms[id]);
                const hidden = channelIds.filter((id) => !perms[id]);
                if (visible.length)
                    io.in(rooms.user(userId)).socketsJoin(visible.map(rooms.channel));
                if (hidden.length)
                    io.in(rooms.user(userId)).socketsLeave(hidden.map(rooms.channel));
            }
        },
        closeChannel: (channelId: string) =>
            io.in(rooms.channel(channelId)).socketsLeave(rooms.channel(channelId)),
        closeServer: (serverId: string, channelIds: string[]) =>
            io
                .in(rooms.server(serverId))
                .socketsLeave([rooms.server(serverId), ...channelIds.map(rooms.channel)]),
    };
}

export type Realtime = ReturnType<typeof createRealtime>;
