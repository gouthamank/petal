import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import {
    grant,
    has,
    topPosition,
    type Member,
    type PermissionKey,
    type Role,
    type ServerDetail,
} from '@petal/protocol';
import { useMe } from '#app/features/shell/useMe';
import { membersQuery, serverQuery } from './queries';
import { useServices } from './services';

export const can = (bits: number, key: PermissionKey) => has(bits, key);

export const DM_PERMISSIONS = grant([
    'viewChannel',
    'sendMessages',
    'attachFiles',
    'addReactions',
    'connect',
    'speak',
    'video',
]);

// A channel created or revealed locally has no resolved bits until the next refresh.
export const channelBits = (detail: ServerDetail, channelId: string) =>
    detail.permissions.channels[channelId] ?? detail.permissions.server;

export const rolesHighestFirst = (roles: Role[]) =>
    [...roles].sort((a, b) => Number(a.everyone) - Number(b.everyone) || b.position - a.position);

export function memberTop(detail: ServerDetail, member: Pick<Member, 'userId' | 'roleIds'>) {
    return topPosition(member.userId, detail.server.ownerId, detail.roles, member.roleIds);
}

export function memberRoles(detail: ServerDetail, member: Pick<Member, 'roleIds'>) {
    const mine = new Set(member.roleIds);
    return rolesHighestFirst(detail.roles.filter((r) => !r.everyone && mine.has(r.id)));
}

export function useServerPermissions(serverId: string) {
    const { api } = useServices();
    const me = useMe();
    const detail = useSuspenseQuery(serverQuery(api, serverId)).data;
    const members = useQuery(membersQuery(api, serverId)).data;
    const roleIds = members?.find((m) => m.userId === me.id)?.roleIds ?? [];
    const bits = detail.permissions.server;
    const owner = detail.server.ownerId === me.id;
    const admin = has(bits, 'administrator');
    const top = memberTop(detail, { userId: me.id, roleIds });
    return {
        detail,
        bits,
        owner,
        admin,
        top,
        can: (key: PermissionKey) => has(bits, key),
        channel: (channelId: string) => channelBits(detail, channelId),
        outranks: (member: Pick<Member, 'userId' | 'roleIds'>) =>
            member.userId !== detail.server.ownerId && (owner || top > memberTop(detail, member)),
        editsRole: (role: Role) => role.position < top,
        assigns: (role: Role) => !role.everyone && role.position < top,
        holds: (key: PermissionKey) => owner || admin || has(bits, key),
    };
}

export type ServerPermissions = ReturnType<typeof useServerPermissions>;

export const permissionGroups = {
    general: [
        'viewChannel',
        'manageChannels',
        'manageRoles',
        'manageServer',
        'createInvites',
        'manageInvites',
        'kickMembers',
        'administrator',
    ],
    text: ['sendMessages', 'attachFiles', 'addReactions', 'manageMessages'],
    voice: ['connect', 'speak', 'video', 'muteMembers', 'deafenMembers', 'moveMembers'],
} as const satisfies Record<string, readonly PermissionKey[]>;

export const ROLE_COLOURS = [
    '#e06c75',
    '#d19a66',
    '#e5c07b',
    '#98c379',
    '#56b6c2',
    '#61afef',
    '#c678dd',
    '#abb2bf',
];
