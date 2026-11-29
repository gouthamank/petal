import type { MemberRole } from './servers';

const rank: Record<MemberRole, number> = { owner: 3, admin: 2, member: 1 };

const allowed = {
    'server:manage': ['owner', 'admin'],
    'server:delete': ['owner'],
    'channel:manage': ['owner', 'admin'],
    'invite:create': ['owner', 'admin', 'member'],
    'invite:manage': ['owner', 'admin'],
    'member:kick': ['owner', 'admin'],
    'member:role': ['owner'],
    'member:nickname': ['owner', 'admin'],
    'message:manage': ['owner', 'admin'],
} as const satisfies Record<string, readonly MemberRole[]>;

export type Action = keyof typeof allowed;

export function can(role: MemberRole | null | undefined, action: Action): boolean {
    return !!role && (allowed[action] as readonly MemberRole[]).includes(role);
}

export function outranks(actor: MemberRole, target: MemberRole): boolean {
    return rank[actor] > rank[target];
}
