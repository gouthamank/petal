import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { ATTACHMENT_MAX_BYTES, has } from '@petal/protocol';
import type { Auth } from '#server/auth';
import { AppError } from '#server/errors';
import { requireUser } from '#server/http';
import type { MessageService } from '#server/services/messages';
import type { Limiter } from '#server/services/limits';
import { safeFileName, type Storage } from '#server/services/storage';
import { strings } from '@petal/strings';

interface Deps {
    auth: Auth;
    messages: MessageService;
    storage: Storage;
    limits: Limiter;
}

type ChannelParams = { Params: { channelId: string } };

export function registerMessageRoutes(
    http: FastifyInstance,
    { auth, messages, storage, limits }: Deps,
) {
    http.get<ChannelParams & { Querystring: { before?: string; limit?: string } }>(
        '/api/channels/:channelId/messages',
        async (request) => {
            const user = await requireUser(auth, request);
            const limit = request.query.limit ? Number(request.query.limit) : undefined;
            return messages.list(request.params.channelId, user.id, request.query.before, limit);
        },
    );

    http.get<{ Params: { messageId: string }; Querystring: { before?: string; limit?: string } }>(
        '/api/messages/:messageId/thread',
        async (request) => {
            const user = await requireUser(auth, request);
            const limit = request.query.limit ? Number(request.query.limit) : undefined;
            return messages.thread(request.params.messageId, user.id, request.query.before, limit);
        },
    );

    http.post<ChannelParams>('/api/channels/:channelId/attachments', async (request, reply) => {
        const user = await requireUser(auth, request);
        if (!limits.take(user.id, 'upload'))
            throw new AppError('RATE_LIMITED', strings.errors.slowDown);
        const { channel, perms } = await messages.channelFor(request.params.channelId, user.id);
        if (channel.type === 'voice')
            throw new AppError('BAD_REQUEST', strings.errors.files.textOnly);
        if (perms !== null && !has(perms, 'attachFiles'))
            throw new AppError('FORBIDDEN', strings.errors.files.cannotAttach);
        await messages.checkUploadAllowed(user.id);
        const file = await request.file({ limits: { fileSize: ATTACHMENT_MAX_BYTES, files: 1 } });
        if (!file) throw new AppError('BAD_REQUEST', strings.errors.files.none);
        const data = await file.toBuffer().catch(() => {
            throw new AppError('BAD_REQUEST', strings.errors.files.tooLarge);
        });
        await messages.checkUploadAllowed(user.id, data.length);
        const name = safeFileName(file.filename);
        const key = `attachments/${channel.id}/${randomUUID()}/${name}`;
        await storage.put(key, data);
        const attachment = await messages.createAttachment(user.id, channel.id, {
            key,
            name,
            size: data.length,
            mime: file.mimetype || 'application/octet-stream',
        });
        return reply.status(201).send(attachment);
    });

    http.delete<{ Params: { attachmentId: string } }>(
        '/api/attachments/:attachmentId',
        async (request, reply) => {
            const user = await requireUser(auth, request);
            const key = await messages.deletePendingAttachment(
                user.id,
                request.params.attachmentId,
            );
            await storage.delete(key).catch(() => {});
            return reply.status(204).send();
        },
    );

    http.get<{ Params: { serverId: string } }>('/api/servers/:serverId/reads', async (request) => {
        const user = await requireUser(auth, request);
        return messages.reads(request.params.serverId, user.id);
    });
}
