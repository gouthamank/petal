import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@petal/protocol';

export type PetalSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export function createSocket(serverUrl: string, token: string | null): PetalSocket {
    return io(serverUrl || undefined, {
        transports: ['websocket'],
        withCredentials: true,
        auth: token ? { token } : {},
    });
}
