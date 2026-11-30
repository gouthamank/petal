import type { Auth } from '#server/auth';
import { toWebHeaders } from '#server/http';
import type { DmService } from '#server/services/dms';
import type { MessageService } from '#server/services/messages';
import type { PermissionService } from '#server/services/permissions';
import type { PresenceService } from '#server/services/presence';
import type { ServerService } from '#server/services/servers';
import type { Storage } from '#server/services/storage';
import type { VoiceService } from '#server/voice/service';
import { registerChatHandlers } from './chat';
import { registerVoiceHandlers } from './voice';
import type { Realtime } from './realtime';
import { rooms } from './realtime';
import { handle, type AppServer } from './register';

export const SERVER_VERSION = '0.1.0';

export interface SocketDeps {
    auth: Auth;
    servers: ServerService;
    permissions: PermissionService;
    messages: MessageService;
    dms: DmService;
    presence: PresenceService;
    realtime: Realtime;
    storage: Storage;
    voice: VoiceService;
}

export function registerSocketHandlers(io: AppServer, deps: SocketDeps): void {
    const { auth, servers, permissions, dms, presence } = deps;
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
        registerVoiceHandlers(socket, deps);

        const { id } = socket.data.user;
        handle(socket, 'presence:set', (input) => presence.set(id, input));
        handle(socket, 'presence:idle', async ({ idle }) => {
            await presence.setIdle(id, socket.id, idle);
            return {};
        });
        socket.on('disconnect', () => void presence.disconnect(id, socket.id));

        const [serverIds, dmIds] = await Promise.all([
            servers.serverIdsFor(id),
            dms.channelIdsFor(id),
        ]);
        const visible = (
            await Promise.all(
                serverIds.map((serverId) =>
                    permissions.visibleChannelIds(serverId, id).catch(() => []),
                ),
            )
        ).flat();
        await socket.join([
            rooms.user(id),
            ...serverIds.map(rooms.server),
            ...visible.map(rooms.channel),
        ]);
        await presence.connect(id, socket.id);
        socket.emit('hello', { serverVersion: SERVER_VERSION });
        socket.emit('presence:snapshot', { entries: await presence.snapshotFor(id) });
        for (const state of await deps.voice.snapshot([...visible, ...dmIds]))
            socket.emit('voice:participants', state);
    });
}
