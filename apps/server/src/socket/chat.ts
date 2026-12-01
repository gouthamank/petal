import { AppError } from '#server/errors';
import type { DmService } from '#server/services/dms';
import type { MessageService } from '#server/services/messages';
import type { Storage } from '#server/services/storage';
import type { Realtime } from './realtime';
import { handle, type AppSocket } from './register';

const NUDGE_COOLDOWN_MS = 10_000;

export function registerChatHandlers(
    socket: AppSocket,
    deps: {
        messages: MessageService;
        dms: DmService;
        realtime: Realtime;
        storage: Storage;
        nudges: Map<string, number>;
    },
) {
    const { messages, dms, realtime, storage, nudges } = deps;
    const me = () => socket.data.user;

    handle(socket, 'message:send', async (input) => {
        const { message, root, audience, revealed, duplicate } = await messages.send(
            me().id,
            input,
        );
        if (duplicate) return message;
        for (const userId of revealed) {
            realtime
                .toUser(userId)
                .emit('dm:upserted', await dms.getFor(userId, message.channelId));
        }
        socket.to(audience).emit('message:created', message);
        if (root) realtime.to(audience).emit('message:updated', root);
        return message;
    });

    handle(socket, 'message:edit', async ({ messageId, content }) => {
        const { message, audience } = await messages.edit(me().id, messageId, content);
        socket.to(audience).emit('message:updated', message);
        return message;
    });

    handle(socket, 'message:delete', async ({ messageId }) => {
        const { channelId, threadId, root, audience, fileKeys } = await messages.remove(
            me().id,
            messageId,
        );
        realtime.to(audience).emit('message:deleted', { channelId, threadId, messageId });
        if (root) realtime.to(audience).emit('message:updated', root);
        await Promise.all(fileKeys.map((key) => storage.delete(key).catch(() => {})));
        return {};
    });

    handle(socket, 'reaction:toggle', async ({ messageId, emoji }) => {
        const { reactions, channelId, threadId, audience } = await messages.toggleReaction(
            me().id,
            messageId,
            emoji,
        );
        socket.to(audience).emit('reaction:updated', { channelId, threadId, messageId, reactions });
        return reactions;
    });

    handle(socket, 'typing', async ({ channelId }) => {
        const { audience } = await messages.channelFor(channelId, me().id);
        socket.to(audience).emit('typing', { channelId, userId: me().id, name: me().name });
        return {};
    });

    handle(socket, 'channel:read', async ({ channelId, messageId }) => {
        await messages.markRead(me().id, channelId, messageId);
        return {};
    });

    handle(socket, 'nudge', async ({ channelId }) => {
        const { audience } = await messages.channelFor(channelId, me().id);
        const key = `${me().id}:${channelId}`;
        const last = nudges.get(key) ?? 0;
        if (Date.now() - last < NUDGE_COOLDOWN_MS)
            throw new AppError('CONFLICT', 'Slow down, you just nudged');
        nudges.set(key, Date.now());
        socket.to(audience).emit('nudge', { channelId, userId: me().id, name: me().name });
        return {};
    });
}
