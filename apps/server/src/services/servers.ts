import { randomBytes } from 'node:crypto';
import { and, asc, count, eq, sql } from 'drizzle-orm';
import {
    can,
    outranks,
    type Action,
    type Channel,
    type ChannelType,
    type Invite,
    type InvitePreview,
    type Member,
    type MemberRole,
    type Server,
    type ServerDetail,
    type ServerSummary,
} from '@petal/protocol';
import { schema, type Db } from '#server/db';
import { AppError } from '#server/errors';

const { servers, serverMembers, channels, invites, user } = schema;

const DEFAULT_CHANNELS: Array<{ type: ChannelType; name: string }> = [
    { type: 'text', name: 'general' },
    { type: 'voice', name: 'Lounge' },
];

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';

function inviteCode(length = 8): string {
    const bytes = randomBytes(length);
    return Array.from(bytes, (b) => INVITE_ALPHABET[b % INVITE_ALPHABET.length]).join('');
}

type ServerRow = typeof servers.$inferSelect;
type ChannelRow = typeof channels.$inferSelect & { serverId: string; type: ChannelType };

const isServerChannel = (c: typeof channels.$inferSelect): c is ChannelRow =>
    c.serverId !== null && c.type !== 'dm';

const toServer = (s: ServerRow): Server => ({
    id: s.id,
    name: s.name,
    icon: s.icon,
    ownerId: s.ownerId,
});

// Only called for rows scoped to a server, never DMs.
const toChannel = (c: typeof channels.$inferSelect): Channel => ({
    id: c.id,
    serverId: c.serverId!,
    type: c.type as ChannelType,
    name: c.name,
    topic: c.topic,
    position: c.position,
});

const memberColumns = {
    userId: serverMembers.userId,
    role: serverMembers.role,
    nickname: serverMembers.nickname,
    joinedAt: serverMembers.joinedAt,
    name: user.name,
    username: user.username,
    image: user.image,
};

interface MemberRow {
    userId: string;
    role: MemberRole;
    nickname: string | null;
    joinedAt: Date;
    name: string;
    username: string;
    image: string | null;
}

const toMember = (m: MemberRow): Member => ({
    userId: m.userId,
    name: m.name,
    username: m.username,
    image: m.image,
    nickname: m.nickname,
    role: m.role,
    joinedAt: m.joinedAt.toISOString(),
});

export function createServerService(db: Db) {
    async function roleOf(serverId: string, userId: string): Promise<MemberRole | null> {
        const [row] = await db
            .select({ role: serverMembers.role })
            .from(serverMembers)
            .where(and(eq(serverMembers.serverId, serverId), eq(serverMembers.userId, userId)));
        return row?.role ?? null;
    }

    async function requireRole(
        serverId: string,
        userId: string,
        action?: Action,
    ): Promise<MemberRole> {
        const role = await roleOf(serverId, userId);
        if (!role) throw new AppError('NOT_FOUND', 'Server not found');
        if (action && !can(role, action))
            throw new AppError('FORBIDDEN', 'You do not have permission to do that');
        return role;
    }

    async function getServer(serverId: string): Promise<Server> {
        const [row] = await db.select().from(servers).where(eq(servers.id, serverId));
        if (!row) throw new AppError('NOT_FOUND', 'Server not found');
        return toServer(row);
    }

    async function getChannelRow(channelId: string): Promise<ChannelRow> {
        const [row] = await db.select().from(channels).where(eq(channels.id, channelId));
        if (!row || !isServerChannel(row)) throw new AppError('NOT_FOUND', 'Channel not found');
        return row;
    }

    async function getMember(serverId: string, userId: string): Promise<Member> {
        const [row] = await db
            .select(memberColumns)
            .from(serverMembers)
            .innerJoin(user, eq(user.id, serverMembers.userId))
            .where(and(eq(serverMembers.serverId, serverId), eq(serverMembers.userId, userId)));
        if (!row) throw new AppError('NOT_FOUND', 'Member not found');
        return toMember(row);
    }

    async function listChannels(serverId: string): Promise<Channel[]> {
        const rows = await db
            .select()
            .from(channels)
            .where(eq(channels.serverId, serverId))
            .orderBy(asc(channels.type), asc(channels.position), asc(channels.createdAt));
        return rows.map(toChannel);
    }

    return {
        roleOf,
        requireRole,

        async serverIdsFor(userId: string): Promise<string[]> {
            const rows = await db
                .select({ id: serverMembers.serverId })
                .from(serverMembers)
                .where(eq(serverMembers.userId, userId));
            return rows.map((r) => r.id);
        },

        async listForUser(userId: string): Promise<ServerSummary[]> {
            const rows = await db
                .select({ server: servers, role: serverMembers.role })
                .from(serverMembers)
                .innerJoin(servers, eq(servers.id, serverMembers.serverId))
                .where(eq(serverMembers.userId, userId))
                .orderBy(asc(serverMembers.joinedAt));
            return rows.map((r) => ({ ...toServer(r.server), role: r.role }));
        },

        async create(userId: string, name: string): Promise<ServerSummary> {
            return db.transaction(async (tx) => {
                const [row] = await tx
                    .insert(servers)
                    .values({ name, ownerId: userId })
                    .returning();
                await tx.insert(serverMembers).values({ serverId: row!.id, userId, role: 'owner' });
                await tx
                    .insert(channels)
                    .values(
                        DEFAULT_CHANNELS.map((c, i) => ({ ...c, serverId: row!.id, position: i })),
                    );
                return { ...toServer(row!), role: 'owner' as const };
            });
        },

        async detail(serverId: string, userId: string): Promise<ServerDetail> {
            const role = await requireRole(serverId, userId);
            return {
                server: await getServer(serverId),
                role,
                channels: await listChannels(serverId),
            };
        },

        async update(
            serverId: string,
            userId: string,
            patch: { name?: string; icon?: string | null },
        ) {
            await requireRole(serverId, userId, 'server:manage');
            const [row] = await db
                .update(servers)
                .set(patch)
                .where(eq(servers.id, serverId))
                .returning();
            return toServer(row!);
        },

        async remove(serverId: string, userId: string): Promise<Server> {
            await requireRole(serverId, userId, 'server:delete');
            const server = await getServer(serverId);
            await db.delete(servers).where(eq(servers.id, serverId));
            return server;
        },

        async createChannel(
            serverId: string,
            userId: string,
            input: { type: ChannelType; name: string; topic?: string },
        ): Promise<Channel> {
            await requireRole(serverId, userId, 'channel:manage');
            const [{ next }] = (await db
                .select({ next: sql<number>`coalesce(max(${channels.position}) + 1, 0)` })
                .from(channels)
                .where(and(eq(channels.serverId, serverId), eq(channels.type, input.type)))) as [
                { next: number },
            ];
            const [row] = await db
                .insert(channels)
                .values({
                    serverId,
                    type: input.type,
                    name: input.name,
                    topic: input.topic || null,
                    position: next,
                })
                .returning();
            return toChannel(row!);
        },

        async updateChannel(
            channelId: string,
            userId: string,
            patch: { name?: string; topic?: string | null },
        ): Promise<Channel> {
            const existing = await getChannelRow(channelId);
            await requireRole(existing.serverId, userId, 'channel:manage');
            const [row] = await db
                .update(channels)
                .set(patch)
                .where(eq(channels.id, channelId))
                .returning();
            return toChannel(row!);
        },

        async channelType(channelId: string): Promise<ChannelType> {
            return (await getChannelRow(channelId)).type;
        },

        async deleteChannel(channelId: string, userId: string): Promise<Channel> {
            const existing = await getChannelRow(channelId);
            await requireRole(existing.serverId, userId, 'channel:manage');
            await db.delete(channels).where(eq(channels.id, channelId));
            return toChannel(existing);
        },

        async reorderChannels(
            serverId: string,
            userId: string,
            channelIds: string[],
        ): Promise<Channel[]> {
            await requireRole(serverId, userId, 'channel:manage');
            const current = await listChannels(serverId);
            const known = new Set(current.map((c) => c.id));
            if (channelIds.length !== known.size || !channelIds.every((id) => known.has(id))) {
                throw new AppError('BAD_REQUEST', 'Channel list does not match the server');
            }
            const typeOf = new Map(current.map((c) => [c.id, c.type]));
            const counters: Record<ChannelType, number> = { text: 0, voice: 0 };
            await db.transaction(async (tx) => {
                for (const id of channelIds) {
                    const type = typeOf.get(id)!;
                    await tx
                        .update(channels)
                        .set({ position: counters[type]++ })
                        .where(eq(channels.id, id));
                }
            });
            return listChannels(serverId);
        },

        async listMembers(serverId: string, userId: string): Promise<Member[]> {
            await requireRole(serverId, userId);
            const rows = await db
                .select(memberColumns)
                .from(serverMembers)
                .innerJoin(user, eq(user.id, serverMembers.userId))
                .where(eq(serverMembers.serverId, serverId))
                .orderBy(asc(user.name));
            return rows.map(toMember);
        },

        getMember,

        async setRole(
            serverId: string,
            actorId: string,
            targetId: string,
            role: 'admin' | 'member',
        ) {
            await requireRole(serverId, actorId, 'member:role');
            const target = await roleOf(serverId, targetId);
            if (!target) throw new AppError('NOT_FOUND', 'Member not found');
            if (target === 'owner')
                throw new AppError('BAD_REQUEST', 'The owner role cannot be changed');
            await db
                .update(serverMembers)
                .set({ role })
                .where(
                    and(eq(serverMembers.serverId, serverId), eq(serverMembers.userId, targetId)),
                );
            return getMember(serverId, targetId);
        },

        async setNickname(
            serverId: string,
            actorId: string,
            targetId: string,
            nickname: string | null,
        ): Promise<Member> {
            const actor = await requireRole(serverId, actorId);
            if (actorId !== targetId) {
                const target = await roleOf(serverId, targetId);
                if (!target) throw new AppError('NOT_FOUND', 'Member not found');
                if (!can(actor, 'member:nickname') || !outranks(actor, target)) {
                    throw new AppError('FORBIDDEN', "You cannot change this member's nickname");
                }
            }
            await db
                .update(serverMembers)
                .set({ nickname })
                .where(
                    and(eq(serverMembers.serverId, serverId), eq(serverMembers.userId, targetId)),
                );
            return getMember(serverId, targetId);
        },

        async kick(serverId: string, actorId: string, targetId: string): Promise<void> {
            const actor = await requireRole(serverId, actorId, 'member:kick');
            const target = await roleOf(serverId, targetId);
            if (!target) throw new AppError('NOT_FOUND', 'Member not found');
            if (!outranks(actor, target))
                throw new AppError('FORBIDDEN', 'You cannot remove this member');
            await db
                .delete(serverMembers)
                .where(
                    and(eq(serverMembers.serverId, serverId), eq(serverMembers.userId, targetId)),
                );
        },

        async leave(serverId: string, userId: string): Promise<void> {
            const role = await requireRole(serverId, userId);
            if (role === 'owner') {
                throw new AppError(
                    'BAD_REQUEST',
                    'The owner cannot leave. Delete the server instead.',
                );
            }
            await db
                .delete(serverMembers)
                .where(and(eq(serverMembers.serverId, serverId), eq(serverMembers.userId, userId)));
        },

        async createInvite(
            serverId: string,
            userId: string,
            input: { maxUses: number | null; expiresInHours: number | null },
        ): Promise<Invite> {
            await requireRole(serverId, userId, 'invite:create');
            const expiresAt = input.expiresInHours
                ? new Date(Date.now() + input.expiresInHours * 3_600_000)
                : null;
            const [row] = await db
                .insert(invites)
                .values({
                    code: inviteCode(),
                    serverId,
                    creatorId: userId,
                    maxUses: input.maxUses,
                    expiresAt,
                })
                .returning();
            const [creator] = await db
                .select({ name: user.name })
                .from(user)
                .where(eq(user.id, userId));
            return {
                code: row!.code,
                serverId,
                maxUses: row!.maxUses,
                uses: row!.uses,
                expiresAt: row!.expiresAt?.toISOString() ?? null,
                createdAt: row!.createdAt.toISOString(),
                creatorName: creator!.name,
            };
        },

        async listInvites(serverId: string, userId: string): Promise<Invite[]> {
            await requireRole(serverId, userId, 'invite:manage');
            const rows = await db
                .select({ invite: invites, creatorName: user.name })
                .from(invites)
                .innerJoin(user, eq(user.id, invites.creatorId))
                .where(eq(invites.serverId, serverId))
                .orderBy(asc(invites.createdAt));
            return rows.map(({ invite, creatorName }) => ({
                code: invite.code,
                serverId,
                maxUses: invite.maxUses,
                uses: invite.uses,
                expiresAt: invite.expiresAt?.toISOString() ?? null,
                createdAt: invite.createdAt.toISOString(),
                creatorName,
            }));
        },

        async revokeInvite(code: string, userId: string): Promise<void> {
            const [row] = await db.select().from(invites).where(eq(invites.code, code));
            if (!row) throw new AppError('NOT_FOUND', 'Invite not found');
            await requireRole(row.serverId, userId, 'invite:manage');
            await db.delete(invites).where(eq(invites.code, code));
        },

        async previewInvite(code: string): Promise<InvitePreview> {
            const [row] = await db
                .select({ invite: invites, server: servers })
                .from(invites)
                .innerJoin(servers, eq(servers.id, invites.serverId))
                .where(eq(invites.code, code));
            if (!row || !usable(row.invite))
                throw new AppError('NOT_FOUND', 'This invite is invalid or has expired');
            const [{ total }] = (await db
                .select({ total: count() })
                .from(serverMembers)
                .where(eq(serverMembers.serverId, row.server.id))) as [{ total: number }];
            return {
                code,
                server: { id: row.server.id, name: row.server.name, icon: row.server.icon },
                memberCount: total,
            };
        },

        async acceptInvite(
            code: string,
            userId: string,
        ): Promise<{ server: ServerSummary; joined: boolean }> {
            return db.transaction(async (tx) => {
                const [invite] = await tx
                    .select()
                    .from(invites)
                    .where(eq(invites.code, code))
                    .for('update');
                if (!invite)
                    throw new AppError('NOT_FOUND', 'This invite is invalid or has expired');
                const [server] = await tx
                    .select()
                    .from(servers)
                    .where(eq(servers.id, invite.serverId));
                const [existing] = await tx
                    .select({ role: serverMembers.role })
                    .from(serverMembers)
                    .where(
                        and(
                            eq(serverMembers.serverId, invite.serverId),
                            eq(serverMembers.userId, userId),
                        ),
                    );
                if (existing)
                    return { server: { ...toServer(server!), role: existing.role }, joined: false };
                if (!usable(invite))
                    throw new AppError('NOT_FOUND', 'This invite is invalid or has expired');

                await tx
                    .insert(serverMembers)
                    .values({ serverId: invite.serverId, userId, role: 'member' });
                await tx
                    .update(invites)
                    .set({ uses: sql`${invites.uses} + 1` })
                    .where(eq(invites.code, code));
                return { server: { ...toServer(server!), role: 'member' as const }, joined: true };
            });
        },
    };
}

function usable(invite: typeof invites.$inferSelect): boolean {
    if (invite.expiresAt && invite.expiresAt.getTime() <= Date.now()) return false;
    if (invite.maxUses !== null && invite.uses >= invite.maxUses) return false;
    return true;
}

export type ServerService = ReturnType<typeof createServerService>;
