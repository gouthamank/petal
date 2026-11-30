import { z } from 'zod';

export const permissionKeys = [
    'viewChannel',
    'sendMessages',
    'attachFiles',
    'addReactions',
    'manageMessages',
    'connect',
    'speak',
    'video',
    'muteMembers',
    'moveMembers',
    'manageChannels',
    'createInvites',
    'manageInvites',
    'manageRoles',
    'manageServer',
    'kickMembers',
    'administrator',
    'deafenMembers',
] as const;
export type PermissionKey = (typeof permissionKeys)[number];

export const PERM = Object.fromEntries(permissionKeys.map((k, i) => [k, 1 << i])) as Record<
    PermissionKey,
    number
>;
export const ALL_PERMISSIONS = (1 << permissionKeys.length) - 1;

// Only these can be changed per channel; server-wide ones come from roles alone.
export const channelPermissionKeys = [
    'viewChannel',
    'sendMessages',
    'attachFiles',
    'addReactions',
    'manageMessages',
    'connect',
    'speak',
    'video',
    'muteMembers',
    'moveMembers',
    'deafenMembers',
    'manageChannels',
    'createInvites',
] as const satisfies readonly PermissionKey[];
export const CHANNEL_MASK = channelPermissionKeys.reduce((m, k) => m | PERM[k], 0);

export const DEFAULT_EVERYONE =
    PERM.viewChannel |
    PERM.sendMessages |
    PERM.attachFiles |
    PERM.addReactions |
    PERM.connect |
    PERM.speak |
    PERM.video |
    PERM.createInvites;

export const permissionBits = z.number().int().min(0).max(ALL_PERMISSIONS);

export const has = (permissions: number, key: PermissionKey) => (permissions & PERM[key]) !== 0;

export function grant(keys: readonly PermissionKey[]): number {
    return keys.reduce((m, k) => m | PERM[k], 0);
}

export interface RoleLike {
    id: string;
    position: number;
    permissions: number;
    everyone: boolean;
}

export interface OverrideLike {
    roleId: string;
    allow: number;
    deny: number;
}

export interface PermissionInput {
    userId: string;
    ownerId: string;
    roles: RoleLike[];
    memberRoleIds: string[];
    overrides?: OverrideLike[];
}

export function serverPermissions({ userId, ownerId, roles, memberRoleIds }: PermissionInput) {
    if (userId === ownerId) return ALL_PERMISSIONS;
    const mine = new Set(memberRoleIds);
    const base = roles
        .filter((r) => r.everyone || mine.has(r.id))
        .reduce((m, r) => m | r.permissions, 0);
    return base & PERM.administrator ? ALL_PERMISSIONS : base;
}

// Server roles, then the @everyone override, then the member's other role overrides combined.
export function channelPermissions(input: PermissionInput): number {
    const base = serverPermissions(input);
    if (base === ALL_PERMISSIONS) return ALL_PERMISSIONS;
    const overrides = input.overrides ?? [];
    const everyone = input.roles.find((r) => r.everyone);
    const apply = (p: number, allow: number, deny: number) =>
        (p & ~(deny & CHANNEL_MASK)) | (allow & CHANNEL_MASK);

    let p = base;
    const forEveryone = overrides.find((o) => o.roleId === everyone?.id);
    if (forEveryone) p = apply(p, forEveryone.allow, forEveryone.deny);

    const mine = new Set(input.memberRoleIds);
    const roleOverrides = overrides.filter((o) => o !== forEveryone && mine.has(o.roleId));
    p = apply(
        p,
        roleOverrides.reduce((m, o) => m | o.allow, 0),
        roleOverrides.reduce((m, o) => m | o.deny, 0),
    );

    return has(p, 'viewChannel') ? p : 0;
}

export function topPosition(
    userId: string,
    ownerId: string,
    roles: RoleLike[],
    memberRoleIds: string[],
): number {
    if (userId === ownerId) return Number.POSITIVE_INFINITY;
    const mine = new Set(memberRoleIds);
    return roles.filter((r) => mine.has(r.id)).reduce((m, r) => Math.max(m, r.position), 0);
}
