import {
    has,
    type IceServer,
    type JoinVoiceAck,
    type MediaSource,
    type ModerationAction,
    type PermissionKey,
} from '@petal/protocol';
import { AppError } from '#server/errors';
import type { PermissionService } from '#server/services/permissions';
import { rooms, type Realtime } from '#server/socket/realtime';
import type { AppServer } from '#server/socket/register';
import { VoiceRoom, type Moderation } from './room';
import type { WorkerPool } from './workers';
import { strings } from '@petal/strings';

interface ChannelInfo {
    serverId: string | null;
    type: 'text' | 'voice' | 'dm';
    participantIds: string[];
}

interface Session {
    channelId: string;
    socketId: string;
}

const PLACEMENT_MS = 30_000;
const UNMODERATED: Moderation = { serverMuted: false, serverDeafened: false };

const moderationPatch: Record<ModerationAction, Partial<Moderation>> = {
    mute: { serverMuted: true },
    unmute: { serverMuted: false },
    deafen: { serverDeafened: true },
    undeafen: { serverDeafened: false },
};

export interface VoiceLog {
    info(data: Record<string, unknown>, msg: string): void;
}

export function createVoiceService(deps: {
    pool: WorkerPool;
    permissions: PermissionService;
    io: AppServer;
    realtime: Realtime;
    channelInfo(channelId: string): Promise<ChannelInfo | null>;
    iceServers(userId: string): IceServer[];
    moderation: {
        get(serverId: string, userId: string): Promise<Moderation>;
        set(serverId: string, userId: string, patch: Partial<Moderation>): Promise<Moderation>;
    };
    resumeGraceMs: number;
    log?: VoiceLog;
}) {
    const { pool, permissions, io, realtime } = deps;
    const log = (msg: string, data: Record<string, unknown>) => deps.log?.info(data, msg);
    const roomsById = new Map<string, Promise<VoiceRoom>>();
    const sessions = new Map<string, Session>();
    const audiences = new Map<string, string[]>();
    // A moderator's move lets the person into a channel they could not connect to themselves.
    const placements = new Map<string, { channelId: string; at: number }>();
    const dropped = new Map<string, NodeJS.Timeout>();

    const audienceOf = (channelId: string, info: ChannelInfo) =>
        info.serverId ? [rooms.channel(channelId)] : info.participantIds.map(rooms.user);

    const sourcePermission = (source: MediaSource) => (source === 'mic' ? 'speak' : 'video');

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
                transportState: (userId, direction, kind, state) =>
                    log(`voice transport ${kind} ${state}`, { userId, channelId, direction }),
            });
            roomsById.set(channelId, room);
            room.catch(() => roomsById.delete(channelId));
        }
        return room;
    }

    async function current(userId: string, socketId: string): Promise<VoiceRoom> {
        const session = sessions.get(userId);
        if (!session || session.socketId !== socketId)
            throw new AppError('BAD_REQUEST', strings.errors.voice.notInCall);
        const room = await roomsById.get(session.channelId);
        if (!room) throw new AppError('BAD_REQUEST', strings.errors.voice.notInCall);
        return room;
    }

    async function roomOf(userId: string) {
        const session = sessions.get(userId);
        return session
            ? ((await roomsById.get(session.channelId)?.catch(() => null)) ?? null)
            : null;
    }

    async function moderatorOver(
        actorId: string,
        targetId: string,
        channelId: string,
        key: PermissionKey,
    ) {
        if (actorId === targetId) throw new AppError('FORBIDDEN', strings.errors.voice.notToSelf);
        const { channel, server: actor } = await permissions.requireChannel(
            channelId,
            actorId,
            key,
        );
        if (channel.type !== 'voice')
            throw new AppError('BAD_REQUEST', strings.errors.voice.notVoice);
        const target = await permissions.access(channel.serverId, targetId).catch(() => {
            throw new AppError('NOT_FOUND', strings.errors.servers.memberNotFound);
        });
        if (actor.top <= target.top)
            throw new AppError('FORBIDDEN', strings.errors.voice.notToMember);
        return channel.serverId;
    }

    async function leave(
        userId: string,
        reason?: 'moved' | 'removed' | 'channel-deleted' | 'disconnected',
    ) {
        const session = sessions.get(userId);
        clearTimeout(dropped.get(userId));
        dropped.delete(userId);
        if (!session) return;
        log('voice leave', { userId, channelId: session.channelId, reason: reason ?? 'left' });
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
            if (!info) throw new AppError('NOT_FOUND', strings.errors.channels.notFound);
            const placed = placements.get(userId);
            placements.delete(userId);
            if (info.serverId) {
                if (placed?.channelId === channelId && Date.now() - placed.at < PLACEMENT_MS)
                    await permissions.access(info.serverId, userId);
                else await permissions.requireChannel(channelId, userId, 'connect');
            } else if (!info.participantIds.includes(userId))
                throw new AppError('NOT_FOUND', strings.errors.channels.notFound);
            if (info.type === 'text')
                throw new AppError('BAD_REQUEST', strings.errors.voice.notVoice);

            const existing = sessions.get(userId);
            const moved = !!existing && existing.socketId !== socketId;
            if (existing) await leave(userId, moved ? 'moved' : undefined);

            const room = await getRoom(channelId, info.serverId);
            const ring =
                info.type === 'dm' && room.empty
                    ? info.participantIds.filter((id) => id !== userId)
                    : [];
            const moderation = info.serverId
                ? await deps.moderation.get(info.serverId, userId)
                : UNMODERATED;
            audiences.set(channelId, audienceOf(channelId, info));
            room.addPeer(userId, socketId, moderation);
            sessions.set(userId, { channelId, socketId });
            log('voice join', { userId, channelId, socketId });
            await io.in(socketId).socketsJoin(rooms.voice(channelId));
            broadcast(room);
            return {
                channelId,
                iceServers: deps.iceServers(userId),
                routerRtpCapabilities: room.rtpCapabilities as unknown as Record<string, unknown>,
                producers: room.producersExcept(userId),
                participants: room.participants(),
                moved,
                ring,
            };
        },

        async leaveIfSocket(userId: string, socketId: string) {
            if (sessions.get(userId)?.socketId === socketId) await leave(userId);
        },

        // The peer and its media stay up for a while so the same person can resume on a new socket.
        socketDropped(userId: string, socketId: string) {
            if (sessions.get(userId)?.socketId !== socketId) return;
            log('voice socket dropped, holding the peer', {
                userId,
                socketId,
                graceMs: deps.resumeGraceMs,
            });
            clearTimeout(dropped.get(userId));
            dropped.set(
                userId,
                setTimeout(() => {
                    dropped.delete(userId);
                    if (sessions.get(userId)?.socketId === socketId) void leave(userId);
                }, deps.resumeGraceMs),
            );
        },

        async resume(userId: string, socketId: string, channelId: string) {
            const session = sessions.get(userId);
            const room = session && (await roomsById.get(session.channelId)?.catch(() => null));
            if (!session || session.channelId !== channelId || !room?.peers.has(userId)) {
                log('voice resume refused', { userId, channelId, socketId });
                throw new AppError('NOT_FOUND', strings.errors.voice.callEnded);
            }
            log('voice resume', { userId, channelId, socketId });
            clearTimeout(dropped.get(userId));
            dropped.delete(userId);
            io.in(session.socketId).socketsLeave(rooms.voice(channelId));
            session.socketId = socketId;
            room.rebind(userId, socketId);
            await io.in(socketId).socketsJoin(rooms.voice(channelId));
            return {
                producers: room.producersExcept(userId),
                ownProducerIds: room.ownProducerIds(userId),
            };
        },

        async restartIce(userId: string, socketId: string, transportId: string) {
            const room = await current(userId, socketId);
            log('voice ice restart', { userId, transportId });
            const iceParameters = await room.restartIce(userId, transportId);
            return { iceParameters: iceParameters as unknown as Record<string, unknown> };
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
            if (room.serverId) {
                const perms = await permissions.channelPerms(room.channelId, userId);
                if (!has(perms, sourcePermission(input.source))) {
                    throw new AppError(
                        'FORBIDDEN',
                        input.source === 'mic'
                            ? strings.errors.voice.cantSpeak
                            : strings.errors.voice.cantVideo,
                    );
                }
            }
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

        async moderate(
            actorId: string,
            input: { channelId: string; userId: string; action: ModerationAction },
        ) {
            const key =
                input.action === 'mute' || input.action === 'unmute'
                    ? 'muteMembers'
                    : 'deafenMembers';
            const serverId = await moderatorOver(actorId, input.userId, input.channelId, key);
            const room = await roomOf(input.userId);
            const inCall = room?.serverId === serverId ? room : null;
            if (inCall && inCall.channelId !== input.channelId)
                throw new AppError('BAD_REQUEST', strings.errors.voice.otherChannel);
            const next = await deps.moderation.set(
                serverId,
                input.userId,
                moderationPatch[input.action],
            );
            if (!inCall) return;
            for (const producerId of await inCall.moderate(input.userId, next)) {
                io.to(rooms.voice(inCall.channelId)).emit('voice:producer:closed', { producerId });
            }
            broadcast(inCall);
        },

        async move(actorId: string, input: { userId: string; channelId: string }) {
            const session = sessions.get(input.userId);
            const room = await roomOf(input.userId);
            if (!session || !room?.serverId)
                throw new AppError('BAD_REQUEST', strings.errors.voice.personNotInCall);
            const serverId = await moderatorOver(
                actorId,
                input.userId,
                room.channelId,
                'moveMembers',
            );
            const { channel } = await permissions.requireChannel(
                input.channelId,
                actorId,
                'connect',
            );
            if (channel.serverId !== serverId || channel.type !== 'voice')
                throw new AppError('BAD_REQUEST', strings.errors.voice.pickVoice);
            if (channel.id === room.channelId) return;
            placements.set(input.userId, { channelId: channel.id, at: Date.now() });
            await leave(input.userId);
            io.to(session.socketId).emit('voice:moved', { channelId: channel.id, serverId });
        },

        async disconnect(actorId: string, input: { channelId: string; userId: string }) {
            await moderatorOver(actorId, input.userId, input.channelId, 'moveMembers');
            const room = await roomOf(input.userId);
            if (room?.channelId !== input.channelId)
                throw new AppError('BAD_REQUEST', strings.errors.voice.personNotInThisCall);
            await leave(input.userId, 'disconnected');
        },

        async closeProducer(userId: string, socketId: string, producerId: string) {
            const room = await current(userId, socketId);
            if (room.closeProducer(userId, producerId)) {
                io.to(rooms.voice(room.channelId)).emit('voice:producer:closed', { producerId });
                broadcast(room);
            }
        },

        async snapshot(channelIds: string[]) {
            const wanted = new Set(channelIds);
            const out: Array<{
                channelId: string;
                participants: ReturnType<VoiceRoom['participants']>;
            }> = [];
            for (const pending of roomsById.values()) {
                const room = await pending.catch(() => null);
                if (room && wanted.has(room.channelId)) {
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

        async enforce(serverId: string, members: Map<string, Record<string, number>>) {
            for (const [userId, session] of [...sessions]) {
                const room = await roomsById.get(session.channelId)?.catch(() => null);
                if (room?.serverId !== serverId) continue;
                const perms = members.get(userId)?.[room.channelId] ?? 0;
                if (!has(perms, 'connect')) {
                    await leave(userId, 'removed');
                    continue;
                }
                const peer = room.peers.get(userId);
                const revoked = [...(peer?.producers.values() ?? [])].filter(
                    (p) => !has(perms, sourcePermission(p.appData.source)),
                );
                for (const p of revoked) {
                    room.closeProducer(userId, p.id);
                    io.to(rooms.voice(room.channelId)).emit('voice:producer:closed', {
                        producerId: p.id,
                    });
                }
                if (revoked.length) broadcast(room);
            }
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
                throw new AppError('NOT_FOUND', strings.errors.channels.notFound);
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
