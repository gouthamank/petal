import type { FastifyInstance } from 'fastify';
import { createDmInput, updateDmInput } from '@petal/protocol';
import type { Auth } from '#server/auth';
import { parseBody, requireUser } from '#server/http';
import type { DmService } from '#server/services/dms';
import type { Realtime } from '#server/socket/realtime';
import type { VoiceService } from '#server/voice/service';

interface Deps {
    auth: Auth;
    dms: DmService;
    realtime: Realtime;
    voice: VoiceService;
}

type DmParams = { Params: { channelId: string } };

export function registerDmRoutes(http: FastifyInstance, { auth, dms, realtime, voice }: Deps) {
    const announce = async (channelId: string, userIds: string[]) => {
        for (const userId of userIds) {
            realtime.toUser(userId).emit('dm:upserted', await dms.getFor(userId, channelId));
        }
    };

    http.get('/api/dms', async (request) => dms.list((await requireUser(auth, request)).id));

    http.get('/api/contacts', async (request) =>
        dms.contacts((await requireUser(auth, request)).id),
    );

    http.post('/api/dms', async (request, reply) => {
        const user = await requireUser(auth, request);
        const input = parseBody(createDmInput, request.body);
        const { channelId, participantIds, created } = await dms.create(user.id, input);
        await announce(
            channelId,
            created && participantIds.length > 2 ? participantIds : [user.id],
        );
        return reply.status(created ? 201 : 200).send(await dms.getFor(user.id, channelId));
    });

    http.patch<DmParams>('/api/dms/:channelId', async (request) => {
        const user = await requireUser(auth, request);
        const { name } = parseBody(updateDmInput, request.body);
        const ids = await dms.rename(user.id, request.params.channelId, name || null);
        await announce(request.params.channelId, ids);
        return dms.getFor(user.id, request.params.channelId);
    });

    http.delete<DmParams>('/api/dms/:channelId', async (request, reply) => {
        const user = await requireUser(auth, request);
        const { channelId } = request.params;
        const { remaining, deleted } = await dms.close(user.id, channelId);
        realtime.toUser(user.id).emit('dm:removed', { channelId });
        if (!deleted && !remaining.includes(user.id)) {
            await voice.dmLeft(channelId, user.id);
            await announce(channelId, remaining);
        }
        return reply.status(204).send();
    });
}
