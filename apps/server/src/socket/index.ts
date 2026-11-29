import type { Auth } from '../auth';
import { toWebHeaders } from '../http';
import type { MessageService } from '../services/messages';
import type { ServerService } from '../services/servers';
import type { Storage } from '../services/storage';
import { registerChatHandlers } from './chat';
import type { Realtime } from './realtime';
import { rooms } from './realtime';
import { handle, type AppServer } from './register';

export const SERVER_VERSION = '0.1.0';

export interface SocketDeps {
    auth: Auth;
    servers: ServerService;
    messages: MessageService;
    realtime: Realtime;
    storage: Storage;
}

export function registerSocketHandlers(io: AppServer, deps: SocketDeps): void {
    const { auth, servers } = deps;
    const nudges = new Map<string, number>();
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
        handle(socket, 'ping', ({ sentAt }) => ({ sentAt, serverAt: Date.now() }));
        registerChatHandlers(socket, { ...deps, nudges });

        const { id } = socket.data.user;
        const serverIds = await servers.serverIdsFor(id);
        await socket.join([rooms.user(id), ...serverIds.map(rooms.server)]);
        socket.emit('hello', { serverVersion: SERVER_VERSION });
    });
}
