import { and, eq, gt, not, sql } from 'drizzle-orm';
import {
    CHANNEL_MASK,
    has,
    type CreateRoleInput,
    type Override,
    type Role,
    type UpdateRoleInput,
} from '@petal/protocol';
import { schema, type Db } from '#server/db';
import { AppError } from '#server/errors';
import type { PermissionService, ServerAccess } from './permissions';
import { toRole } from './servers';
import { strings } from '@petal/strings';

const { roles, memberRoles, channelOverrides } = schema;

const BELOW = strings.errors.roles.below;
const NOT_YOURS = strings.errors.roles.notYours;

function roleIn(actor: ServerAccess, roleId: string) {
    const role = actor.roles.find((r) => r.id === roleId);
    if (!role) throw new AppError('NOT_FOUND', strings.errors.roles.notFound);
    return role;
}

const ownsBits = (actor: number, before: number, after: number) =>
    ((before ^ after) & ~actor) === 0;

export function createRoleService(db: Db, permissions: PermissionService) {
    const manager = (serverId: string, userId: string) =>
        permissions.requireServer(serverId, userId, 'manageRoles');

    return {
        async list(serverId: string, userId: string): Promise<Role[]> {
            return (await permissions.access(serverId, userId)).roles.map(toRole);
        },

        async create(serverId: string, userId: string, input: CreateRoleInput): Promise<Role> {
            const actor = await manager(serverId, userId);
            const bits = input.permissions ?? 0;
            if (!ownsBits(actor.permissions, 0, bits)) throw new AppError('FORBIDDEN', NOT_YOURS);
            const row = await db.transaction(async (tx) => {
                await tx
                    .update(roles)
                    .set({ position: sql`${roles.position} + 1` })
                    .where(and(eq(roles.serverId, serverId), not(roles.everyone)));
                const [created] = await tx
                    .insert(roles)
                    .values({
                        serverId,
                        name: input.name,
                        color: input.color ?? null,
                        permissions: bits,
                        hoist: input.hoist ?? false,
                        position: 1,
                    })
                    .returning();
                return created!;
            });
            return toRole(row);
        },

        async update(
            serverId: string,
            roleId: string,
            userId: string,
            input: UpdateRoleInput,
        ): Promise<Role> {
            const actor = await manager(serverId, userId);
            const role = roleIn(actor, roleId);
            if (role.position >= actor.top) throw new AppError('FORBIDDEN', BELOW);
            if (
                input.permissions !== undefined &&
                !ownsBits(actor.permissions, role.permissions, input.permissions)
            )
                throw new AppError('FORBIDDEN', NOT_YOURS);
            // @everyone keeps its name and look; only its permissions are editable.
            const patch = role.everyone
                ? { permissions: input.permissions }
                : {
                      name: input.name,
                      color: input.color,
                      permissions: input.permissions,
                      hoist: input.hoist,
                  };
            const set = Object.fromEntries(
                Object.entries(patch).filter(([, v]) => v !== undefined),
            );
            if (!Object.keys(set).length) return toRole(role);
            const [row] = await db.update(roles).set(set).where(eq(roles.id, roleId)).returning();
            return toRole(row!);
        },

        async remove(serverId: string, roleId: string, userId: string): Promise<void> {
            const actor = await manager(serverId, userId);
            const role = roleIn(actor, roleId);
            if (role.everyone)
                throw new AppError('BAD_REQUEST', strings.errors.roles.everyoneDelete);
            if (role.position >= actor.top) throw new AppError('FORBIDDEN', BELOW);
            await db.transaction(async (tx) => {
                await tx.delete(roles).where(eq(roles.id, roleId));
                await tx
                    .update(roles)
                    .set({ position: sql`${roles.position} - 1` })
                    .where(and(eq(roles.serverId, serverId), gt(roles.position, role.position)));
            });
        },

        async reorder(serverId: string, userId: string, roleIds: string[]): Promise<Role[]> {
            const actor = await manager(serverId, userId);
            const ordered = actor.roles.filter((r) => !r.everyone);
            const known = new Set(ordered.map((r) => r.id));
            if (
                roleIds.length !== known.size ||
                new Set(roleIds).size !== known.size ||
                !roleIds.every((id) => known.has(id))
            )
                throw new AppError('BAD_REQUEST', strings.errors.roles.changed);
            const moves = roleIds
                .map((id, i) => ({ role: roleIn(actor, id), position: roleIds.length - i }))
                .filter((m) => m.role.position !== m.position);
            if (moves.some((m) => m.role.position >= actor.top || m.position >= actor.top))
                throw new AppError('FORBIDDEN', BELOW);
            await db.transaction(async (tx) => {
                for (const m of moves) {
                    await tx
                        .update(roles)
                        .set({ position: m.position })
                        .where(eq(roles.id, m.role.id));
                }
            });
            return (await permissions.serverRoles(serverId)).map(toRole);
        },

        async setMemberRoles(
            serverId: string,
            actorId: string,
            targetId: string,
            roleIds: string[],
        ): Promise<void> {
            const actor = await manager(serverId, actorId);
            const target = await permissions.access(serverId, targetId).catch(() => {
                throw new AppError('NOT_FOUND', strings.errors.servers.memberNotFound);
            });
            const next = [...new Set(roleIds)];
            for (const id of next) {
                if (roleIn(actor, id).everyone)
                    throw new AppError('BAD_REQUEST', strings.errors.roles.everyoneAssign);
            }
            const before = new Set(target.memberRoleIds);
            const changed = [
                ...next.filter((id) => !before.has(id)),
                ...target.memberRoleIds.filter((id) => !next.includes(id)),
            ];
            if (changed.some((id) => roleIn(actor, id).position >= actor.top))
                throw new AppError('FORBIDDEN', BELOW);
            await db.transaction(async (tx) => {
                await tx
                    .delete(memberRoles)
                    .where(
                        and(eq(memberRoles.serverId, serverId), eq(memberRoles.userId, targetId)),
                    );
                if (next.length)
                    await tx
                        .insert(memberRoles)
                        .values(next.map((roleId) => ({ serverId, userId: targetId, roleId })));
            });
        },

        async overrides(channelId: string, userId: string): Promise<Override[]> {
            const { server, permissions: mine } = await permissions.requireChannel(
                channelId,
                userId,
            );
            if (!has(mine, 'manageChannels') && !has(server.permissions, 'manageRoles'))
                throw new AppError('FORBIDDEN', strings.errors.forbidden);
            return (await permissions.overridesFor([channelId])).map((o) => ({
                roleId: o.roleId,
                allow: o.allow,
                deny: o.deny,
            }));
        },

        async setOverrides(
            channelId: string,
            userId: string,
            input: Override[],
        ): Promise<{ serverId: string; overrides: Override[] }> {
            const {
                channel,
                server,
                permissions: mine,
            } = await permissions.requireChannel(channelId, userId, 'manageChannels');
            const key = (o: Pick<Override, 'roleId'>) => o.roleId;
            if (new Set(input.map(key)).size !== input.length)
                throw new AppError('BAD_REQUEST', strings.errors.roles.duplicate);
            const next = input
                .map((o) => ({ ...o, allow: o.allow & CHANNEL_MASK, deny: o.deny & CHANNEL_MASK }))
                .filter((o) => o.allow || o.deny);
            if (next.some((o) => o.allow & o.deny))
                throw new AppError('BAD_REQUEST', strings.errors.roles.allowAndDeny);
            const roleIds = new Set(server.roles.map((r) => r.id));
            if (next.some((o) => !roleIds.has(o.roleId)))
                throw new AppError('BAD_REQUEST', strings.errors.roles.notFound);
            const current = new Map(
                (await permissions.overridesFor([channelId])).map((o) => [key(o), o]),
            );
            const targets = new Set([...current.keys(), ...next.map(key)]);
            for (const k of targets) {
                const before = current.get(k);
                const after = next.find((o) => key(o) === k);
                if (
                    !ownsBits(mine, before?.allow ?? 0, after?.allow ?? 0) ||
                    !ownsBits(mine, before?.deny ?? 0, after?.deny ?? 0)
                )
                    throw new AppError('FORBIDDEN', NOT_YOURS);
            }
            await db.transaction(async (tx) => {
                await tx.delete(channelOverrides).where(eq(channelOverrides.channelId, channelId));
                if (next.length)
                    await tx
                        .insert(channelOverrides)
                        .values(next.map((o) => ({ channelId, ...o })));
            });
            return { serverId: channel.serverId, overrides: next };
        },
    };
}

export type RoleService = ReturnType<typeof createRoleService>;
