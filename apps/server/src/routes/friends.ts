import type { FastifyInstance } from 'fastify';
import { friendRequestInput, type Friend } from '@petal/protocol';
import type { Auth } from '#server/auth';
import { parseBody, requireUser } from '#server/http';
import type { FriendService } from '#server/services/friends';
import type { PresenceService } from '#server/services/presence';
import type { Realtime } from '#server/socket/realtime';

interface Deps {
    auth: Auth;
    friends: FriendService;
    realtime: Realtime;
    presence: PresenceService;
}

type UserParams = { Params: { userId: string } };

export function registerFriendRoutes(
    http: FastifyInstance,
    { auth, friends, realtime, presence }: Deps,
) {
    const announce = async (a: string, b: string) => {
        for (const [viewer, other] of [
            [a, b],
            [b, a],
        ] as const) {
            const friend = await friends.friendFor(viewer, other);
            if (friend) realtime.toUser(viewer).emit('friend:upserted', friend);
            else realtime.toUser(viewer).emit('friend:removed', { userId: other });
        }
    };
    // Newly accepted friends need each other's presence straight away.
    const introduce = async (a: string, b: string) => {
        await presence.publish(a, true);
        await presence.publish(b, true);
    };

    http.get('/api/friends', async (request) =>
        friends.list((await requireUser(auth, request)).id),
    );

    http.post('/api/friends', async (request, reply) => {
        const me = await requireUser(auth, request);
        const { username } = parseBody(friendRequestInput, request.body);
        const { otherId, accepted } = await friends.request(me.id, username);
        await announce(me.id, otherId);
        if (accepted) await introduce(me.id, otherId);
        return reply.status(201).send((await friends.friendFor(me.id, otherId)) as Friend);
    });

    http.post<UserParams>('/api/friends/:userId/accept', async (request) => {
        const me = await requireUser(auth, request);
        await friends.accept(me.id, request.params.userId);
        await announce(me.id, request.params.userId);
        await introduce(me.id, request.params.userId);
        return friends.friendFor(me.id, request.params.userId);
    });

    http.delete<UserParams>('/api/friends/:userId', async (request, reply) => {
        const me = await requireUser(auth, request);
        if (await friends.remove(me.id, request.params.userId)) {
            await announce(me.id, request.params.userId);
        }
        return reply.status(204).send();
    });

    http.get('/api/blocks', async (request) =>
        friends.blocked((await requireUser(auth, request)).id),
    );

    http.put<UserParams>('/api/blocks/:userId', async (request, reply) => {
        const me = await requireUser(auth, request);
        await friends.block(me.id, request.params.userId);
        await announce(me.id, request.params.userId);
        return reply.status(204).send();
    });

    http.delete<UserParams>('/api/blocks/:userId', async (request, reply) => {
        const me = await requireUser(auth, request);
        await friends.unblock(me.id, request.params.userId);
        return reply.status(204).send();
    });
}
