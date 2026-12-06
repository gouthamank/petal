import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import {
    channelPermissions,
    has,
    serverPermissions,
    topPosition,
    type ChannelType,
    type OverrideLike,
    type PermissionKey,
} from '@petal/protocol';
import { schema, type Db } from '#server/db';
import { AppError } from '#server/errors';
import { strings } from '@petal/strings';

const { servers, serverMembers, channels, roles, memberRoles, channelOverrides } = schema;

export type RoleRow = typeof roles.$inferSelect;
export type ServerChannelRow = typeof channels.$inferSelect & {
    serverId: string;
    type: ChannelType;
};

export interface ServerAccess {
    serverId: string;
    userId: string;
    ownerId: string;
    roles: RoleRow[];
    memberRoleIds: string[];
    permissions: number;
    top: number;
}

const FORBIDDEN = strings.errors.forbidden;

// Servers a user belongs to, oldest membership first.
export function joinedServers(db: Db, userId: string) {
    return db
        .select({ server: servers })
        .from(serverMembers)
        .innerJoin(servers, eq(servers.id, serverMembers.serverId))
        .where(eq(serverMembers.userId, userId))
        .orderBy(asc(serverMembers.joinedAt));
}

const toOverride = (
    o: typeof channelOverrides.$inferSelect,
): OverrideLike & { channelId: string } => ({
    channelId: o.channelId,
    roleId: o.roleId,
    allow: o.allow,
    deny: o.deny,
});

export function createPermissionService(db: Db) {
    async function serverRoles(serverId: string): Promise<RoleRow[]> {
        return db
            .select()
            .from(roles)
            .where(eq(roles.serverId, serverId))
            .orderBy(desc(roles.position));
    }

    async function access(serverId: string, userId: string): Promise<ServerAccess> {
        const [row] = await db
            .select({ ownerId: servers.ownerId })
            .from(serverMembers)
            .innerJoin(servers, eq(servers.id, serverMembers.serverId))
            .where(and(eq(serverMembers.serverId, serverId), eq(serverMembers.userId, userId)));
        if (!row) throw new AppError('NOT_FOUND', strings.errors.servers.notFound);
        const [allRoles, mine] = await Promise.all([
            serverRoles(serverId),
            db
                .select({ roleId: memberRoles.roleId })
                .from(memberRoles)
                .where(and(eq(memberRoles.serverId, serverId), eq(memberRoles.userId, userId))),
        ]);
        const memberRoleIds = mine.map((r) => r.roleId);
        const input = { userId, ownerId: row.ownerId, roles: allRoles, memberRoleIds };
        return {
            serverId,
            userId,
            ownerId: row.ownerId,
            roles: allRoles,
            memberRoleIds,
            permissions: serverPermissions(input),
            top: topPosition(userId, row.ownerId, allRoles, memberRoleIds),
        };
    }

    async function overridesFor(channelIds: string[]) {
        if (!channelIds.length) return [];
        const rows = await db
            .select()
            .from(channelOverrides)
            .where(inArray(channelOverrides.channelId, channelIds));
        return rows.map(toOverride);
    }

    const resolve = (a: ServerAccess, overrides: OverrideLike[]) =>
        channelPermissions({
            userId: a.userId,
            ownerId: a.ownerId,
            roles: a.roles,
            memberRoleIds: a.memberRoleIds,
            overrides,
        });

    async function serverChannels(serverId: string): Promise<ServerChannelRow[]> {
        const rows = await db
            .select()
            .from(channels)
            .where(eq(channels.serverId, serverId))
            .orderBy(asc(channels.type), asc(channels.position), asc(channels.createdAt));
        return rows as ServerChannelRow[];
    }

    async function channelRow(channelId: string): Promise<ServerChannelRow> {
        const [row] = await db.select().from(channels).where(eq(channels.id, channelId));
        if (!row?.serverId || row.type === 'dm')
            throw new AppError('NOT_FOUND', strings.errors.channels.notFound);
        return row as ServerChannelRow;
    }

    async function channelAccess(channelId: string, userId: string) {
        const channel = await channelRow(channelId);
        const server = await access(channel.serverId, userId).catch(() => {
            throw new AppError('NOT_FOUND', strings.errors.channels.notFound);
        });
        const permissions = resolve(server, await overridesFor([channelId]));
        return { channel, server, permissions };
    }

    const permsFor = (
        a: ServerAccess,
        list: ServerChannelRow[],
        overrides: Array<OverrideLike & { channelId: string }>,
    ) =>
        Object.fromEntries(
            list.map((c) => [
                c.id,
                resolve(
                    a,
                    overrides.filter((o) => o.channelId === c.id),
                ),
            ]),
        ) as Record<string, number>;

    async function channelPermsMap(a: ServerAccess, list: ServerChannelRow[]) {
        return permsFor(a, list, await overridesFor(list.map((c) => c.id)));
    }

    return {
        access,
        serverRoles,
        serverChannels,
        channelRow,
        overridesFor,

        async serverPerms(serverId: string, userId: string): Promise<number> {
            return (await access(serverId, userId)).permissions;
        },

        async requireServer(serverId: string, userId: string, key?: PermissionKey) {
            const a = await access(serverId, userId);
            if (key && !has(a.permissions, key)) throw new AppError('FORBIDDEN', FORBIDDEN);
            return a;
        },

        async channelPerms(channelId: string, userId: string): Promise<number> {
            return (await channelAccess(channelId, userId).catch(() => null))?.permissions ?? 0;
        },

        // Hidden channels answer NOT_FOUND so their existence does not leak.
        async requireChannel(channelId: string, userId: string, key?: PermissionKey) {
            const result = await channelAccess(channelId, userId);
            if (!result.permissions)
                throw new AppError('NOT_FOUND', strings.errors.channels.notFound);
            if (key && !has(result.permissions, key)) throw new AppError('FORBIDDEN', FORBIDDEN);
            return result;
        },

        async visibleChannels(serverId: string, userId: string) {
            const a = await access(serverId, userId);
            const list = await serverChannels(serverId);
            const perms = await channelPermsMap(a, list);
            const visible = list.filter((c) => perms[c.id]);
            return {
                access: a,
                channels: visible,
                permissions: Object.fromEntries(visible.map((c) => [c.id, perms[c.id]!])),
            };
        },

        async visibleForUser(userId: string) {
            const joined = await joinedServers(db, userId);
            const serverIds = joined.map((r) => r.server.id);
            if (!serverIds.length) return [];
            const [allRoles, mine, allChannels] = await Promise.all([
                db
                    .select()
                    .from(roles)
                    .where(inArray(roles.serverId, serverIds))
                    .orderBy(desc(roles.position)),
                db
                    .select({ roleId: memberRoles.roleId })
                    .from(memberRoles)
                    .where(
                        and(
                            eq(memberRoles.userId, userId),
                            inArray(memberRoles.serverId, serverIds),
                        ),
                    ),
                db
                    .select()
                    .from(channels)
                    .where(inArray(channels.serverId, serverIds))
                    .orderBy(asc(channels.type), asc(channels.position), asc(channels.createdAt)),
            ]);
            const overrides = await overridesFor(allChannels.map((c) => c.id));
            const myRoleIds = new Set(mine.map((r) => r.roleId));
            return joined.map(({ server }) => {
                const serverRoles = allRoles.filter((r) => r.serverId === server.id);
                const memberRoleIds = serverRoles
                    .filter((r) => myRoleIds.has(r.id))
                    .map((r) => r.id);
                const input = {
                    userId,
                    ownerId: server.ownerId,
                    roles: serverRoles,
                    memberRoleIds,
                };
                const a: ServerAccess = {
                    serverId: server.id,
                    userId,
                    ownerId: server.ownerId,
                    roles: serverRoles,
                    memberRoleIds,
                    permissions: serverPermissions(input),
                    top: topPosition(userId, server.ownerId, serverRoles, memberRoleIds),
                };
                const list = allChannels.filter(
                    (c) => c.serverId === server.id,
                ) as ServerChannelRow[];
                const perms = permsFor(a, list, overrides);
                const visible = list.filter((c) => perms[c.id]);
                return {
                    server,
                    access: a,
                    channels: visible,
                    permissions: Object.fromEntries(visible.map((c) => [c.id, perms[c.id]!])),
                };
            });
        },

        async visibleChannelIds(serverId: string, userId: string): Promise<string[]> {
            const a = await access(serverId, userId);
            const perms = await channelPermsMap(a, await serverChannels(serverId));
            return Object.keys(perms).filter((id) => perms[id]);
        },

        async everyMember(serverId: string) {
            const [server] = await db
                .select({ ownerId: servers.ownerId })
                .from(servers)
                .where(eq(servers.id, serverId));
            if (!server)
                return { channelIds: [], members: new Map<string, Record<string, number>>() };
            const [allRoles, list, members, assigned] = await Promise.all([
                serverRoles(serverId),
                serverChannels(serverId),
                db
                    .select({ userId: serverMembers.userId })
                    .from(serverMembers)
                    .where(eq(serverMembers.serverId, serverId)),
                db
                    .select({ userId: memberRoles.userId, roleId: memberRoles.roleId })
                    .from(memberRoles)
                    .where(eq(memberRoles.serverId, serverId)),
            ]);
            const overrides = await overridesFor(list.map((c) => c.id));
            const out = new Map<string, Record<string, number>>();
            for (const { userId } of members) {
                const memberRoleIds = assigned
                    .filter((r) => r.userId === userId)
                    .map((r) => r.roleId);
                const input = { userId, ownerId: server.ownerId, roles: allRoles, memberRoleIds };
                out.set(
                    userId,
                    Object.fromEntries(
                        list.map((c) => [
                            c.id,
                            channelPermissions({
                                ...input,
                                overrides: overrides.filter((o) => o.channelId === c.id),
                            }),
                        ]),
                    ),
                );
            }
            return { channelIds: list.map((c) => c.id), members: out };
        },
    };
}

export type PermissionService = ReturnType<typeof createPermissionService>;
