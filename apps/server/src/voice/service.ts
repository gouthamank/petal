import type { types } from 'mediasoup';
import type { IceServer, JoinVoiceAck } from '@petal/protocol';
import { AppError } from '#server/errors';
import type { ServerService } from '#server/services/servers';
import { rooms, type Realtime } from '#server/socket/realtime';
import type { AppServer } from '#server/socket/register';
import { VoiceRoom } from './room';
import type { WorkerPool } from './workers';

interface ChannelInfo {
    serverId: string | null;
    type: 'text' | 'voice' | 'dm';
    participantIds: string[];
}

interface Session {
    channelId: string;
    socketId: string;
}

export function createVoiceService(deps: {
    pool: WorkerPool;
    servers: ServerService;
    io: AppServer;
    realtime: Realtime;
    channelInfo(channelId: string): Promise<ChannelInfo | null>;
    iceServers(userId: string): IceServer[];
}) {
    const { pool, servers, io, realtime } = deps;
    const roomsById = new Map<string, Promise<VoiceRoom>>();
    const sessions = new Map<string, Session>();
    const audiences = new Map<string, string[]>();

    const audienceOf = (info: ChannelInfo) =>
        info.serverId ? [rooms.server(info.serverId)] : info.participantIds.map(rooms.user);

    const broadcast = (room: VoiceRoom) =>
        realtime.to(audiences.get(room.channelId) ?? []).emit('voice:participants', {
            channelId: room.channelId,
            participants: room.participants(),
        });

    function getRoom(channelId: string, serverId: string | null): Promise<VoiceRoom> {
        let room = roomsById.get(channelId);
        if (!room) {
            room = VoiceRoom.create(channelId, serverId, pool.next(), {
                speakers: (speakers) =>
                    io.to(rooms.voice(channelId)).emit('voice:speakers', { channelId, speakers }),
                consumerClosed: (socketId, consumerId) =>
                    io.to(socketId).emit('voice:consumer:closed', { consumerId }),
                producerPaused: (producerId, paused) =>
                    io
                        .to(rooms.voice(channelId))
                        .emit('voice:producer:paused', { producerId, paused }),
            });
            roomsById.set(channelId, room);
            room.catch(() => roomsById.delete(channelId));
        }
        return room;
    }

    async function current(userId: string, socketId: string): Promise<VoiceRoom> {
        const session = sessions.get(userId);
        if (!session || session.socketId !== socketId)
            throw new AppError('BAD_REQUEST', 'Not in a voice channel');
        const room = await roomsById.get(session.channelId);
        if (!room) throw new AppError('BAD_REQUEST', 'Not in a voice channel');
        return room;
    }

    async function leave(userId: string, reason?: 'moved' | 'removed' | 'channel-deleted') {
        const session = sessions.get(userId);
        if (!session) return;
        sessions.delete(userId);
        const room = await roomsById.get(session.channelId);
        io.in(session.socketId).socketsLeave(rooms.voice(session.channelId));
        if (reason) io.to(session.socketId).emit('voice:ended', { reason });
        if (!room) return;
        for (const producerId of room.removePeer(userId)) {
            io.to(rooms.voice(room.channelId)).emit('voice:producer:closed', { producerId });
        }
        broadcast(room);
        if (room.empty) {
            roomsById.delete(room.channelId);
            audiences.delete(room.channelId);
            room.close();
        }
    }

    return {
        current,
        leave,

        async join(
            userId: string,
            socketId: string,
            channelId: string,
        ): Promise<JoinVoiceAck & { ring: string[] }> {
            const info = await deps.channelInfo(channelId);
            if (!info) throw new AppError('NOT_FOUND', 'Channel not found');
            if (info.serverId) await servers.requireRole(info.serverId, userId);
            else if (!info.participantIds.includes(userId))
                throw new AppError('NOT_FOUND', 'Channel not found');
            if (info.type === 'text')
                throw new AppError('BAD_REQUEST', 'That is not a voice channel');

            const existing = sessions.get(userId);
            if (existing) await leave(userId, existing.socketId !== socketId ? 'moved' : undefined);

            const room = await getRoom(channelId, info.serverId);
            const ring =
                info.type === 'dm' && room.empty
                    ? info.participantIds.filter((id) => id !== userId)
                    : [];
            audiences.set(channelId, audienceOf(info));
            room.addPeer(userId, socketId);
            sessions.set(userId, { channelId, socketId });
            await io.in(socketId).socketsJoin(rooms.voice(channelId));
            broadcast(room);
            return {
                channelId,
                iceServers: deps.iceServers(userId),
                routerRtpCapabilities: room.rtpCapabilities as unknown as Record<string, unknown>,
                producers: room.producersExcept(userId),
                participants: room.participants(),
                ring,
            };
        },

        async leaveIfSocket(userId: string, socketId: string) {
            if (sessions.get(userId)?.socketId === socketId) await leave(userId);
        },

        async setState(
            userId: string,
            socketId: string,
            state: { muted: boolean; deafened: boolean },
        ) {
            const room = await current(userId, socketId);
            room.setState(userId, state);
            broadcast(room);
        },

        async produce(
            userId: string,
            socketId: string,
            input: Parameters<VoiceRoom['produce']>[1],
        ): Promise<{ producerId: string }> {
            const room = await current(userId, socketId);
            const { producer, superseded } = await room.produce(userId, input);
            for (const s of superseded) {
                io.to(rooms.voice(room.channelId)).emit('voice:producer:closed', {
                    producerId: s.producerId,
                });
            }
            io.to(rooms.voice(room.channelId)).except(socketId).emit('voice:producer:new', {
                producerId: producer.id,
                userId,
                kind: producer.kind,
                source: input.source,
                paused: producer.paused,
            });
            broadcast(room);
            return { producerId: producer.id };
        },

        async closeProducer(userId: string, socketId: string, producerId: string) {
            const room = await current(userId, socketId);
            if (room.closeProducer(userId, producerId)) {
                io.to(rooms.voice(room.channelId)).emit('voice:producer:closed', { producerId });
                broadcast(room);
            }
        },

        async snapshot(serverIds: string[], dmChannelIds: string[]) {
            const wanted = new Set([...serverIds, ...dmChannelIds]);
            const out: Array<{
                channelId: string;
                participants: ReturnType<VoiceRoom['participants']>;
            }> = [];
            for (const pending of roomsById.values()) {
                const room = await pending.catch(() => null);
                if (room && wanted.has(room.serverId ?? room.channelId)) {
                    out.push({ channelId: room.channelId, participants: room.participants() });
                }
            }
            return out;
        },

        async removeMember(serverId: string, userId: string) {
            const session = sessions.get(userId);
            const room = session ? await roomsById.get(session.channelId) : undefined;
            if (room?.serverId === serverId) await leave(userId, 'removed');
        },

        async closeChannel(channelId: string) {
            const room = await roomsById.get(channelId);
            if (!room) return;
            for (const userId of [...room.peers.keys()]) await leave(userId, 'channel-deleted');
        },

        async closeServer(serverId: string) {
            for (const pending of [...roomsById.values()]) {
                const room = await pending.catch(() => null);
                if (room?.serverId === serverId) {
                    for (const userId of [...room.peers.keys()])
                        await leave(userId, 'channel-deleted');
                }
            }
        },

        async decline(userId: string, channelId: string) {
            const info = await deps.channelInfo(channelId);
            if (info?.type !== 'dm' || !info.participantIds.includes(userId))
                throw new AppError('NOT_FOUND', 'Channel not found');
            realtime
                .to(info.participantIds.map(rooms.user))
                .emit('call:declined', { channelId, userId });
        },

        async dmLeft(channelId: string, userId: string) {
            const session = sessions.get(userId);
            if (session?.channelId === channelId) await leave(userId, 'removed');
        },

        activeRooms: () => roomsById.size,
    };
}

export type VoiceService = ReturnType<typeof createVoiceService>;
export type DtlsParameters = types.DtlsParameters;
