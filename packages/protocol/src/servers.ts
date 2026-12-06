import { z } from 'zod';
import { strings } from '@petal/strings';
import { permissionBits } from './permissions';

export const channelTypes = ['text', 'voice'] as const;
export type ChannelType = (typeof channelTypes)[number];
export const channelKinds = ['text', 'voice', 'dm'] as const;

export const serverSchema = z.object({
    id: z.string(),
    name: z.string(),
    icon: z.string().nullable(),
    ownerId: z.string(),
});
export type Server = z.infer<typeof serverSchema>;

export type ServerSummary = Server;

export const channelSchema = z.object({
    id: z.string(),
    serverId: z.string(),
    type: z.enum(channelTypes),
    name: z.string(),
    topic: z.string().nullable(),
    position: z.number().int(),
});
export type Channel = z.infer<typeof channelSchema>;

export const memberSchema = z.object({
    userId: z.string(),
    name: z.string(),
    username: z.string(),
    image: z.string().nullable(),
    roleIds: z.array(z.string()),
    joinedAt: z.string(),
});
export type Member = z.infer<typeof memberSchema>;

export const ROLE_COLOR = /^#[0-9a-f]{6}$/i;

export const roleSchema = z.object({
    id: z.string(),
    name: z.string(),
    color: z.string().nullable(),
    position: z.number().int(),
    permissions: permissionBits,
    everyone: z.boolean(),
    hoist: z.boolean(),
});
export type Role = z.infer<typeof roleSchema>;

export const overrideSchema = z.object({
    roleId: z.string(),
    allow: permissionBits,
    deny: permissionBits,
});
export type Override = z.infer<typeof overrideSchema>;

// Channels are only the ones the viewer can see; permissions are the viewer's own.
export const serverDetailSchema = z.object({
    server: serverSchema,
    roles: z.array(roleSchema),
    channels: z.array(channelSchema),
    permissions: z.object({
        server: permissionBits,
        channels: z.record(z.string(), permissionBits),
    }),
});
export type ServerDetail = z.infer<typeof serverDetailSchema>;

export const inviteSchema = z.object({
    code: z.string(),
    serverId: z.string(),
    maxUses: z.number().int().nullable(),
    uses: z.number().int(),
    expiresAt: z.string().nullable(),
    createdAt: z.string(),
    creatorName: z.string(),
});
export type Invite = z.infer<typeof inviteSchema>;

export const invitePreviewSchema = z.object({
    code: z.string(),
    server: serverSchema.pick({ id: true, name: true, icon: true }),
    memberCount: z.number().int(),
    onlineCount: z.number().int(),
});
export type InvitePreview = z.infer<typeof invitePreviewSchema>;

export function normalizeChannelName(type: ChannelType, name: string): string {
    const trimmed = name.trim().replace(/\s+/g, ' ');
    if (type === 'voice') return trimmed.slice(0, 32);
    return trimmed
        .toLowerCase()
        .replace(/ /g, '-')
        .replace(/[^\p{L}\p{N}_-]/gu, '')
        .replace(/-+/g, '-')
        .slice(0, 32);
}

const serverName = z.string().trim().min(1, strings.errors.servers.nameRequired).max(48);
const topic = z.string().trim().max(256);

export const createServerInput = z.object({ name: serverName });
export const updateServerInput = z.object({ name: serverName });

export const createChannelInput = z
    .object({ type: z.enum(channelTypes), name: z.string(), topic: topic.optional() })
    .transform((c) => ({ ...c, name: normalizeChannelName(c.type, c.name) }))
    .refine((c) => c.name.length > 0, {
        message: strings.errors.servers.nameRequired,
        path: ['name'],
    });
export type CreateChannelInput = z.input<typeof createChannelInput>;

export const updateChannelInput = z.object({
    name: z.string().optional(),
    topic: topic.nullable().optional(),
});
export type UpdateChannelInput = z.input<typeof updateChannelInput>;

export const reorderChannelsInput = z.object({ channelIds: z.array(z.string()).min(1) });

export const inviteExpiryHours = [1, 24, 168] as const;
export const createInviteInput = z.object({
    maxUses: z.number().int().min(1).max(100).nullable().default(null),
    expiresInHours: z
        .union(
            inviteExpiryHours.map((h) => z.literal(h)) as [
                z.ZodLiteral<1>,
                z.ZodLiteral<24>,
                z.ZodLiteral<168>,
            ],
        )
        .nullable()
        .default(24),
});
export type CreateInviteInput = z.input<typeof createInviteInput>;

export const updateMemberInput = z.object({
    roleIds: z.array(z.string()).max(50),
});

const roleName = z.string().trim().min(1, strings.errors.servers.nameRequired).max(32);
const roleColor = z.string().regex(ROLE_COLOR).nullable();

export const createRoleInput = z.object({
    name: roleName,
    color: roleColor.optional(),
    permissions: permissionBits.optional(),
    hoist: z.boolean().optional(),
});
export type CreateRoleInput = z.input<typeof createRoleInput>;

export const updateRoleInput = z.object({
    name: roleName.optional(),
    color: roleColor.optional(),
    permissions: permissionBits.optional(),
    hoist: z.boolean().optional(),
});
export type UpdateRoleInput = z.input<typeof updateRoleInput>;

// Highest first; @everyone is always last and is not listed.
export const reorderRolesInput = z.object({ roleIds: z.array(z.string()).min(1) });

export const channelOverridesInput = z.object({ overrides: z.array(overrideSchema).max(100) });
export type UpdateMemberInput = z.input<typeof updateMemberInput>;

export function parseInviteCode(input: string): string | null {
    const trimmed = input.trim();
    const match = trimmed.match(/invite\/([A-Za-z0-9]+)\/?$/) ?? trimmed.match(/^([A-Za-z0-9]+)$/);
    return match?.[1] ?? null;
}
