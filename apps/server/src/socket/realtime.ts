import type { AppServer } from './register';

export const rooms = {
    user: (id: string) => `user:${id}`,
    server: (id: string) => `server:${id}`,
    voice: (channelId: string) => `voice:${channelId}`,
};

export function createRealtime(io: AppServer) {
    return {
        to: (audience: string[]) => io.to(audience),
        toUser: (userId: string) => io.to(rooms.user(userId)),
        toUsers: (userIds: string[]) => io.to(userIds.map(rooms.user)),
        toServer: (serverId: string) => io.to(rooms.server(serverId)),
        subscribe: (userId: string, serverId: string) =>
            io.in(rooms.user(userId)).socketsJoin(rooms.server(serverId)),
        unsubscribe: (userId: string, serverId: string) =>
            io.in(rooms.user(userId)).socketsLeave(rooms.server(serverId)),
        closeServer: (serverId: string) =>
            io.in(rooms.server(serverId)).socketsLeave(rooms.server(serverId)),
    };
}

export type Realtime = ReturnType<typeof createRealtime>;
