import type { Auth } from '../auth';
import { toWebHeaders } from '../http';
import type { ServerService } from '../services/servers';
import { rooms } from './realtime';
import { handle, type AppServer } from './register';

export const SERVER_VERSION = '0.1.0';

export function registerSocketHandlers(io: AppServer, auth: Auth, servers: ServerService): void {
    io.use(async (socket, next) => {
        const headers = toWebHeaders(socket.handshake.headers);
        const token: unknown = socket.handshake.auth.token;
        if (typeof token === 'string' && token) headers.set('authorization', `Bearer ${token}`);
        const session = await auth.api.getSession({ headers }).catch(() => null);
        if (!session) return next(new Error('UNAUTHORIZED'));
        socket.data.user = { id: session.user.id, name: session.user.name };
        next();
    });

    io.on('connection', async (socket) => {
        const { id } = socket.data.user;
        const serverIds = await servers.serverIdsFor(id);
        await socket.join([rooms.user(id), ...serverIds.map(rooms.server)]);
        socket.emit('hello', { serverVersion: SERVER_VERSION });

        handle(socket, 'ping', ({ sentAt }) => ({ sentAt, serverAt: Date.now() }));
    });
}
