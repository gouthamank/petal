import { randomBytes } from 'node:crypto';
import { and, asc, count, desc, eq, inArray, sql } from 'drizzle-orm';
import {
    DEFAULT_EVERYONE,
    PERM,
    type Channel,
    type ChannelType,
    type Invite,
    type InvitePreview,
    type Member,
    type Role,
    type Server,
    type ServerDetail,
    type ServerSummary,
} from '@petal/protocol';
import { schema, type Db } from '#server/db';
import { AppError } from '#server/errors';
import type { PermissionService, RoleRow } from './permissions';

const { servers, serverMembers, channels, invites, user, roles, memberRoles } = schema;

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

export const toServer = (s: ServerRow): Server => ({
    id: s.id,
    name: s.name,
    icon: s.icon,
    ownerId: s.ownerId,
});

// Only called for rows scoped to a server, never DMs.
export const toChannel = (c: typeof channels.$inferSelect): Channel => ({
    id: c.id,
    serverId: c.serverId!,
    type: c.type as ChannelType,
    name: c.name,
    topic: c.topic,
    position: c.position,
});

export const toRole = (r: RoleRow): Role => ({
    id: r.id,
    name: r.name,
    color: r.color,
    position: r.position,
    permissions: r.permissions,
    everyone: r.everyone,
    hoist: r.hoist,
});

const memberColumns = {
    userId: serverMembers.userId,
    joinedAt: serverMembers.joinedAt,
    name: user.name,
    username: user.username,
    image: user.image,
};

interface MemberRow {
    userId: string;
    joinedAt: Date;
    name: string;
    username: string;
    image: string | null;
}

const toMember = (m: MemberRow, roleIds: string[]): Member => ({
    userId: m.userId,
    name: m.name,
    username: m.username,
    image: m.image,
    roleIds,
    joinedAt: m.joinedAt.toISOString(),
});

export function createServerService(db: Db, permissions: PermissionService) {
    async function roleIdsBy(serverId: string, userIds?: string[]) {
        const rows = await db
            .select({ userId: memberRoles.userId, roleId: memberRoles.roleId })
            .from(memberRoles)
            .innerJoin(roles, eq(roles.id, memberRoles.roleId))
            .where(
                and(
                    eq(memberRoles.serverId, serverId),
                    userIds ? inArray(memberRoles.userId, userIds) : undefined,
                ),
            )
            .orderBy(desc(roles.position));
        const out = new Map<string, string[]>();
        for (const r of rows) out.set(r.userId, [...(out.get(r.userId) ?? []), r.roleId]);
        return out;
    }

    async function getServer(serverId: string): Promise<Server> {
        const [row] = await db.select().from(servers).where(eq(servers.id, serverId));
        if (!row) throw new AppError('NOT_FOUND', 'Server not found');
        return toServer(row);
    }

    async function getMember(serverId: string, userId: string): Promise<Member> {
        const [row] = await db
            .select(memberColumns)
            .from(serverMembers)
            .innerJoin(user, eq(user.id, serverMembers.userId))
            .where(and(eq(serverMembers.serverId, serverId), eq(serverMembers.userId, userId)));
        if (!row) throw new AppError('NOT_FOUND', 'Member not found');
        return toMember(row, (await roleIdsBy(serverId, [userId])).get(userId) ?? []);
    }

    async function targetAccess(serverId: string, userId: string) {
        return permissions.access(serverId, userId).catch(() => {
            throw new AppError('NOT_FOUND', 'Member not found');
        });
    }

    async function visibleChannels(serverId: string, userId: string): Promise<Channel[]> {
        return (await permissions.visibleChannels(serverId, userId)).channels.map(toChannel);
    }

    return {
        async serverIdsFor(userId: string): Promise<string[]> {
            const rows = await db
                .select({ id: serverMembers.serverId })
                .from(serverMembers)
                .where(eq(serverMembers.userId, userId));
            return rows.map((r) => r.id);
        },

        async listForUser(userId: string): Promise<ServerSummary[]> {
            const rows = await db
                .select({ server: servers })
                .from(serverMembers)
                .innerJoin(servers, eq(servers.id, serverMembers.serverId))
                .where(eq(serverMembers.userId, userId))
                .orderBy(asc(serverMembers.joinedAt));
            return rows.map((r) => toServer(r.server));
        },

        async create(userId: string, name: string): Promise<ServerSummary> {
            return db.transaction(async (tx) => {
                const [row] = await tx
                    .insert(servers)
                    .values({ name, ownerId: userId })
                    .returning();
                await tx.insert(serverMembers).values({ serverId: row!.id, userId });
                await tx.insert(roles).values([
                    {
                        serverId: row!.id,
                        name: '@everyone',
                        position: 0,
                        permissions: DEFAULT_EVERYONE,
                        everyone: true,
                    },
                    {
                        serverId: row!.id,
                        name: 'Admin',
                        position: 1,
                        permissions: PERM.administrator,
                        hoist: true,
                    },
                ]);
                await tx
                    .insert(channels)
                    .values(
                        DEFAULT_CHANNELS.map((c, i) => ({ ...c, serverId: row!.id, position: i })),
                    );
                return toServer(row!);
            });
        },

        async detail(serverId: string, userId: string): Promise<ServerDetail> {
            const visible = await permissions.visibleChannels(serverId, userId);
            return {
                server: await getServer(serverId),
                roles: visible.access.roles.map(toRole),
                channels: visible.channels.map(toChannel),
                permissions: {
                    server: visible.access.permissions,
                    channels: visible.permissions,
                },
            };
        },

        async update(
            serverId: string,
            userId: string,
            patch: { name?: string; icon?: string | null },
        ) {
            await permissions.requireServer(serverId, userId, 'manageServer');
            const [row] = await db
                .update(servers)
                .set(patch)
                .where(eq(servers.id, serverId))
                .returning();
            return toServer(row!);
        },

        async remove(serverId: string, userId: string): Promise<Server> {
            const server = await getServer(serverId);
            await permissions.access(serverId, userId);
            if (server.ownerId !== userId)
                throw new AppError('FORBIDDEN', 'Only the owner can delete the server');
            await db.delete(servers).where(eq(servers.id, serverId));
            return server;
        },

        async createChannel(
            serverId: string,
            userId: string,
            input: { type: ChannelType; name: string; topic?: string },
        ): Promise<Channel> {
            await permissions.requireServer(serverId, userId, 'manageChannels');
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
            await permissions.requireChannel(channelId, userId, 'manageChannels');
            const [row] = await db
                .update(channels)
                .set(patch)
                .where(eq(channels.id, channelId))
                .returning();
            return toChannel(row!);
        },

        async channelType(channelId: string): Promise<ChannelType> {
            return (await permissions.channelRow(channelId)).type;
        },

        async deleteChannel(channelId: string, userId: string): Promise<Channel> {
            const { channel: existing } = await permissions.requireChannel(
                channelId,
                userId,
                'manageChannels',
            );
            await db.delete(channels).where(eq(channels.id, channelId));
            return toChannel(existing);
        },

        async reorderChannels(
            serverId: string,
            userId: string,
            channelIds: string[],
        ): Promise<Channel[]> {
            await permissions.requireServer(serverId, userId, 'manageChannels');
            const all = await permissions.serverChannels(serverId);
            const visible = await visibleChannels(serverId, userId);
            const known = new Set(visible.map((c) => c.id));
            if (
                channelIds.length !== known.size ||
                new Set(channelIds).size !== known.size ||
                !channelIds.every((id) => known.has(id))
            ) {
                throw new AppError('BAD_REQUEST', 'Channel list does not match the server');
            }
            const typeOf = new Map(all.map((c) => [c.id, c.type]));
            // Hidden channels keep their slots; visible ones fill the remaining slots in the new order.
            const order = new Map<string, number>();
            for (const type of ['text', 'voice'] as const) {
                const queue = channelIds.filter((id) => typeOf.get(id) === type);
                all.filter((c) => c.type === type).forEach((c, i) => {
                    order.set(known.has(c.id) ? queue.shift()! : c.id, i);
                });
            }
            await db.transaction(async (tx) => {
                for (const [id, position] of order) {
                    await tx.update(channels).set({ position }).where(eq(channels.id, id));
                }
            });
            return visibleChannels(serverId, userId);
        },

        async listMembers(serverId: string, userId: string): Promise<Member[]> {
            await permissions.access(serverId, userId);
            const rows = await db
                .select(memberColumns)
                .from(serverMembers)
                .innerJoin(user, eq(user.id, serverMembers.userId))
                .where(eq(serverMembers.serverId, serverId))
                .orderBy(asc(user.name));
            const roleIds = await roleIdsBy(serverId);
            return rows.map((r) => toMember(r, roleIds.get(r.userId) ?? []));
        },

        getMember,

        async kick(serverId: string, actorId: string, targetId: string): Promise<void> {
            const actor = await permissions.requireServer(serverId, actorId, 'kickMembers');
            const target = await targetAccess(serverId, targetId);
            if (actor.top <= target.top)
                throw new AppError('FORBIDDEN', 'You cannot remove this member');
            await db
                .delete(serverMembers)
                .where(
                    and(eq(serverMembers.serverId, serverId), eq(serverMembers.userId, targetId)),
                );
        },

        async voiceModeration(serverId: string, userId: string) {
            const [row] = await db
                .select({
                    serverMuted: serverMembers.serverMuted,
                    serverDeafened: serverMembers.serverDeafened,
                })
                .from(serverMembers)
                .where(and(eq(serverMembers.serverId, serverId), eq(serverMembers.userId, userId)));
            return row ?? { serverMuted: false, serverDeafened: false };
        },

        async setVoiceModeration(
            serverId: string,
            userId: string,
            patch: { serverMuted?: boolean; serverDeafened?: boolean },
        ) {
            const [row] = await db
                .update(serverMembers)
                .set(patch)
                .where(and(eq(serverMembers.serverId, serverId), eq(serverMembers.userId, userId)))
                .returning({
                    serverMuted: serverMembers.serverMuted,
                    serverDeafened: serverMembers.serverDeafened,
                });
            if (!row) throw new AppError('NOT_FOUND', 'Member not found');
            return row;
        },

        async leave(serverId: string, userId: string): Promise<void> {
            const { ownerId } = await permissions.access(serverId, userId);
            if (ownerId === userId) {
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
            await permissions.requireServer(serverId, userId, 'createInvites');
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
            await permissions.requireServer(serverId, userId, 'manageInvites');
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
            await permissions.requireServer(row.serverId, userId, 'manageInvites');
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
                    .select({ userId: serverMembers.userId })
                    .from(serverMembers)
                    .where(
                        and(
                            eq(serverMembers.serverId, invite.serverId),
                            eq(serverMembers.userId, userId),
                        ),
                    );
                if (existing) return { server: toServer(server!), joined: false };
                if (!usable(invite))
                    throw new AppError('NOT_FOUND', 'This invite is invalid or has expired');

                await tx.insert(serverMembers).values({ serverId: invite.serverId, userId });
                await tx
                    .update(invites)
                    .set({ uses: sql`${invites.uses} + 1` })
                    .where(eq(invites.code, code));
                return { server: toServer(server!), joined: true };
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
