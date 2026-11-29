import type { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '@petal/protocol';
import { handle, type AppSocket } from './register';

export const SERVER_VERSION = '0.1.0';

export function registerSocketHandlers(
    io: Server<ClientToServerEvents, ServerToClientEvents>,
): void {
    io.on('connection', (socket: AppSocket) => {
        socket.emit('hello', { serverVersion: SERVER_VERSION });

        handle(socket, 'ping', ({ sentAt }) => ({ sentAt, serverAt: Date.now() }));
    });
}
