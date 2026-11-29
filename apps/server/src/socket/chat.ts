import { AppError } from '../errors';
import type { MessageService } from '../services/messages';
import type { Storage } from '../services/storage';
import type { Realtime } from './realtime';
import { rooms } from './realtime';
import { handle, type AppSocket } from './register';

const NUDGE_COOLDOWN_MS = 10_000;

export function registerChatHandlers(
    socket: AppSocket,
    deps: {
        messages: MessageService;
        realtime: Realtime;
        storage: Storage;
        nudges: Map<string, number>;
    },
) {
    const { messages, realtime, storage, nudges } = deps;
    const me = () => socket.data.user;

    handle(socket, 'message:send', async (input) => {
        const { message, serverId } = await messages.send(me().id, input);
        socket.to(rooms.server(serverId)).emit('message:created', message);
        return message;
    });

    handle(socket, 'message:edit', async ({ messageId, content }) => {
        const { message, serverId } = await messages.edit(me().id, messageId, content);
        socket.to(rooms.server(serverId)).emit('message:updated', message);
        return message;
    });

    handle(socket, 'message:delete', async ({ messageId }) => {
        const { channelId, serverId, fileKeys } = await messages.remove(me().id, messageId);
        realtime.toServer(serverId).emit('message:deleted', { channelId, messageId });
        await Promise.all(fileKeys.map((key) => storage.delete(key).catch(() => {})));
        return {};
    });

    handle(socket, 'reaction:toggle', async ({ messageId, emoji }) => {
        const { reactions, channelId, serverId } = await messages.toggleReaction(
            me().id,
            messageId,
            emoji,
        );
        socket
            .to(rooms.server(serverId))
            .emit('reaction:updated', { channelId, messageId, reactions });
        return reactions;
    });

    handle(socket, 'typing', async ({ channelId }) => {
        const { channel } = await messages.channelFor(channelId, me().id);
        socket
            .to(rooms.server(channel.serverId))
            .emit('typing', { channelId, userId: me().id, name: me().name });
        return {};
    });

    handle(socket, 'channel:read', async ({ channelId, messageId }) => {
        await messages.markRead(me().id, channelId, messageId);
        return {};
    });

    handle(socket, 'nudge', async ({ channelId }) => {
        const { channel } = await messages.channelFor(channelId, me().id);
        const key = `${me().id}:${channelId}`;
        const last = nudges.get(key) ?? 0;
        if (Date.now() - last < NUDGE_COOLDOWN_MS)
            throw new AppError('CONFLICT', 'Slow down, you just nudged');
        nudges.set(key, Date.now());
        socket
            .to(rooms.server(channel.serverId))
            .emit('nudge', { channelId, userId: me().id, name: me().name });
        return {};
    });
}
