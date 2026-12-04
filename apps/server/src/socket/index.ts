import { parseProtocol, PROTOCOL } from '@petal/protocol';
import type { Auth } from '#server/auth';
import { toWebHeaders } from '#server/http';
import type { DmService } from '#server/services/dms';
import type { Limiter } from '#server/services/limits';
import type { MessageService } from '#server/services/messages';
import type { PermissionService } from '#server/services/permissions';
import type { PresenceService } from '#server/services/presence';
import type { ServerService } from '#server/services/servers';
import type { SnapshotService } from '#server/services/snapshot';
import type { Storage } from '#server/services/storage';
import type { VoiceService } from '#server/voice/service';
import { registerChatHandlers } from './chat';
import { registerVoiceHandlers } from './voice';
import type { Realtime } from './realtime';
import { rooms } from './realtime';
import { handle, type AppServer, type SocketLog } from './register';

export const SERVER_VERSION = '0.1.0';

export interface SocketDeps {
    auth: Auth;
    servers: ServerService;
    snapshot: SnapshotService;
    permissions: PermissionService;
    messages: MessageService;
    dms: DmService;
    presence: PresenceService;
    realtime: Realtime;
    storage: Storage;
    voice: VoiceService;
    log?: SocketLog;
    minProtocol: number;
    limits: Limiter;
}

export function registerSocketHandlers(io: AppServer, deps: SocketDeps): void {
    const { auth, presence, snapshot } = deps;
    io.use(async (socket, next) => {
        const protocol = parseProtocol((socket.handshake.auth as { protocol?: unknown }).protocol);
        if (protocol < deps.minProtocol) {
            deps.log?.info({ protocol }, 'client too old');
            const err = Object.assign(new Error('UPGRADE_REQUIRED'), {
                data: { min: deps.minProtocol, latest: PROTOCOL },
            });
            return next(err);
        }
        const headers = toWebHeaders(socket.handshake.headers);
        const token: unknown = socket.handshake.auth.token;
        if (typeof token === 'string' && token) headers.set('authorization', `Bearer ${token}`);
        const session = await auth.api.getSession({ headers }).catch(() => null);
        if (!session) return next(new Error('UNAUTHORIZED'));
        socket.data.user = { id: session.user.id, name: session.user.name };
        socket.data.limits = deps.limits;
        socket.data.log = deps.log;
        next();
    });

    io.on('connection', async (socket) => {
        handle(socket, 'ping', ({ sentAt }) => ({ sentAt, serverAt: Date.now() }));
        registerChatHandlers(socket, deps);
        registerVoiceHandlers(socket, deps);

        const { id } = socket.data.user;
        handle(socket, 'presence:set', (input) => presence.set(id, input));
        handle(socket, 'presence:idle', async ({ idle }) => {
            await presence.setIdle(id, socket.id, idle);
            return {};
        });
        deps.log?.info({ userId: id, socketId: socket.id }, 'socket connect');
        socket.on('disconnect', (reason) => {
            deps.log?.info({ userId: id, socketId: socket.id, reason }, 'socket disconnect');
            void presence.disconnect(id, socket.id);
        });

        const visible = await snapshot.visibleFor(id);
        await socket.join([
            rooms.user(id),
            ...visible.map((v) => rooms.server(v.server.id)),
            ...visible.flatMap((v) => v.channels.map((c) => rooms.channel(c.id))),
        ]);
        await presence.connect(id, socket.id);
        socket.emit(
            'ready',
            await snapshot.readyFor(id, visible, {
                serverVersion: SERVER_VERSION,
                protocol: PROTOCOL,
                minProtocol: deps.minProtocol,
            }),
        );
    });
}
