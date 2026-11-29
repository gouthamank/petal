import type { FastifyInstance } from 'fastify';
import {
    createChannelInput,
    createInviteInput,
    createServerInput,
    normalizeChannelName,
    reorderChannelsInput,
    updateChannelInput,
    updateMemberInput,
    updateServerInput,
} from '@petal/protocol';
import type { Auth } from '#server/auth';
import { AppError } from '#server/errors';
import { parseBody, requireUser } from '#server/http';
import type { ServerService } from '#server/services/servers';
import type { Storage } from '#server/services/storage';
import type { Realtime } from '#server/socket/realtime';
import type { VoiceService } from '#server/voice/service';
import { deleteStoredFile, storeImageUpload } from './uploads';

interface Deps {
    auth: Auth;
    servers: ServerService;
    realtime: Realtime;
    storage: Storage;
    voice: VoiceService;
}

type ServerParams = { Params: { serverId: string } };
type ChannelParams = { Params: { channelId: string } };
type MemberParams = { Params: { serverId: string; userId: string } };
type InviteParams = { Params: { code: string } };

export function registerServerRoutes(
    http: FastifyInstance,
    { auth, servers, realtime, storage, voice }: Deps,
) {
    const user = (request: Parameters<typeof requireUser>[1]) => requireUser(auth, request);

    http.get('/api/servers', async (request) => servers.listForUser((await user(request)).id));

    http.post('/api/servers', async (request, reply) => {
        const me = await user(request);
        const summary = await servers.create(
            me.id,
            parseBody(createServerInput, request.body).name,
        );
        await realtime.subscribe(me.id, summary.id);
        realtime.toUser(me.id).emit('server:joined', summary);
        return reply.status(201).send(summary);
    });

    http.get<ServerParams>('/api/servers/:serverId', async (request) =>
        servers.detail(request.params.serverId, (await user(request)).id),
    );

    http.patch<ServerParams>('/api/servers/:serverId', async (request) => {
        const me = await user(request);
        const server = await servers.update(
            request.params.serverId,
            me.id,
            parseBody(updateServerInput, request.body),
        );
        realtime.toServer(server.id).emit('server:updated', server);
        return server;
    });

    http.post<ServerParams>('/api/servers/:serverId/icon', async (request) => {
        const me = await user(request);
        const { serverId } = request.params;
        await servers.requireRole(serverId, me.id, 'server:manage');
        const previous = (await servers.detail(serverId, me.id)).server.icon;
        const icon = await storeImageUpload(request, storage, `server-icons/${serverId}`);
        const server = await servers.update(serverId, me.id, { icon });
        await deleteStoredFile(storage, previous);
        realtime.toServer(serverId).emit('server:updated', server);
        return server;
    });

    http.delete<ServerParams>('/api/servers/:serverId', async (request, reply) => {
        const me = await user(request);
        const server = await servers.remove(request.params.serverId, me.id);
        await deleteStoredFile(storage, server.icon);
        realtime
            .toServer(server.id)
            .emit('server:removed', { serverId: server.id, reason: 'deleted' });
        await voice.closeServer(server.id);
        realtime.closeServer(server.id);
        return reply.status(204).send();
    });

    http.post<ServerParams>('/api/servers/:serverId/leave', async (request, reply) => {
        const me = await user(request);
        const { serverId } = request.params;
        await servers.leave(serverId, me.id);
        await voice.removeMember(serverId, me.id);
        await realtime.unsubscribe(me.id, serverId);
        realtime.toServer(serverId).emit('member:removed', { serverId, userId: me.id });
        realtime.toUser(me.id).emit('server:removed', { serverId, reason: 'left' });
        return reply.status(204).send();
    });

    http.post<ServerParams>('/api/servers/:serverId/channels', async (request, reply) => {
        const me = await user(request);
        const channel = await servers.createChannel(
            request.params.serverId,
            me.id,
            parseBody(createChannelInput, request.body),
        );
        realtime.toServer(channel.serverId).emit('channel:upserted', channel);
        return reply.status(201).send(channel);
    });

    http.put<ServerParams>('/api/servers/:serverId/channels/order', async (request) => {
        const me = await user(request);
        const { serverId } = request.params;
        const channels = await servers.reorderChannels(
            serverId,
            me.id,
            parseBody(reorderChannelsInput, request.body).channelIds,
        );
        realtime.toServer(serverId).emit('channels:reordered', { serverId, channels });
        return channels;
    });

    http.patch<ChannelParams>('/api/channels/:channelId', async (request) => {
        const me = await user(request);
        const { channelId } = request.params;
        const input = parseBody(updateChannelInput, request.body);
        const patch: { name?: string; topic?: string | null } = {};
        if (input.name !== undefined) {
            patch.name = normalizeChannelName(await servers.channelType(channelId), input.name);
            if (!patch.name) throw new AppError('BAD_REQUEST', 'Name is required');
        }
        if (input.topic !== undefined) patch.topic = input.topic || null;
        const channel = await servers.updateChannel(channelId, me.id, patch);
        realtime.toServer(channel.serverId).emit('channel:upserted', channel);
        return channel;
    });

    http.delete<ChannelParams>('/api/channels/:channelId', async (request, reply) => {
        const me = await user(request);
        const channel = await servers.deleteChannel(request.params.channelId, me.id);
        await voice.closeChannel(channel.id);
        realtime
            .toServer(channel.serverId)
            .emit('channel:deleted', { serverId: channel.serverId, channelId: channel.id });
        return reply.status(204).send();
    });

    http.get<ServerParams>('/api/servers/:serverId/members', async (request) =>
        servers.listMembers(request.params.serverId, (await user(request)).id),
    );

    http.patch<MemberParams>('/api/servers/:serverId/members/:userId', async (request) => {
        const me = await user(request);
        const { serverId } = request.params;
        const userId = request.params.userId === 'me' ? me.id : request.params.userId;
        const input = parseBody(updateMemberInput, request.body);
        let member = input.role ? await servers.setRole(serverId, me.id, userId, input.role) : null;
        if (input.nickname !== undefined) {
            member = await servers.setNickname(serverId, me.id, userId, input.nickname);
        }
        realtime.toServer(serverId).emit('member:upserted', { serverId, member: member! });
        return member;
    });

    http.delete<MemberParams>('/api/servers/:serverId/members/:userId', async (request, reply) => {
        const me = await user(request);
        const { serverId, userId } = request.params;
        await servers.kick(serverId, me.id, userId);
        await voice.removeMember(serverId, userId);
        await realtime.unsubscribe(userId, serverId);
        realtime.toServer(serverId).emit('member:removed', { serverId, userId });
        realtime.toUser(userId).emit('server:removed', { serverId, reason: 'kicked' });
        return reply.status(204).send();
    });

    http.post<ServerParams>('/api/servers/:serverId/invites', async (request, reply) => {
        const me = await user(request);
        const invite = await servers.createInvite(
            request.params.serverId,
            me.id,
            parseBody(createInviteInput, request.body),
        );
        return reply.status(201).send(invite);
    });

    http.get<ServerParams>('/api/servers/:serverId/invites', async (request) =>
        servers.listInvites(request.params.serverId, (await user(request)).id),
    );

    http.delete<InviteParams>('/api/invites/:code', async (request, reply) => {
        await servers.revokeInvite(request.params.code, (await user(request)).id);
        return reply.status(204).send();
    });

    http.get<InviteParams>('/api/invites/:code', async (request) =>
        servers.previewInvite(request.params.code),
    );

    http.post<InviteParams>('/api/invites/:code/accept', async (request) => {
        const me = await user(request);
        const { server, joined } = await servers.acceptInvite(request.params.code, me.id);
        if (joined) {
            const member = await servers.getMember(server.id, me.id);
            realtime.toServer(server.id).emit('member:upserted', { serverId: server.id, member });
            await realtime.subscribe(me.id, server.id);
            realtime.toUser(me.id).emit('server:joined', server);
        }
        return server;
    });
}
