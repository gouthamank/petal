import { z } from 'zod';

export const memberRoles = ['owner', 'admin', 'member'] as const;
export type MemberRole = (typeof memberRoles)[number];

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

export const serverSummarySchema = serverSchema.extend({ role: z.enum(memberRoles) });
export type ServerSummary = z.infer<typeof serverSummarySchema>;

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
    nickname: z.string().nullable(),
    role: z.enum(memberRoles),
    joinedAt: z.string(),
});
export type Member = z.infer<typeof memberSchema>;

export const serverDetailSchema = z.object({
    server: serverSchema,
    role: z.enum(memberRoles),
    channels: z.array(channelSchema),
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

const serverName = z.string().trim().min(1, 'Name is required').max(48);
const topic = z.string().trim().max(256);

export const createServerInput = z.object({ name: serverName });
export const updateServerInput = z.object({ name: serverName });

export const createChannelInput = z
    .object({ type: z.enum(channelTypes), name: z.string(), topic: topic.optional() })
    .transform((c) => ({ ...c, name: normalizeChannelName(c.type, c.name) }))
    .refine((c) => c.name.length > 0, { message: 'Name is required', path: ['name'] });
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

export const updateMemberInput = z
    .object({
        role: z.enum(['admin', 'member']).optional(),
        nickname: z
            .string()
            .trim()
            .max(32)
            .nullable()
            .optional()
            .transform((n) => (n === '' ? null : n)),
    })
    .refine((m) => m.role !== undefined || m.nickname !== undefined, {
        message: 'Nothing to update',
    });
export type UpdateMemberInput = z.input<typeof updateMemberInput>;

export function parseInviteCode(input: string): string | null {
    const trimmed = input.trim();
    const match = trimmed.match(/invite\/([A-Za-z0-9]+)\/?$/) ?? trimmed.match(/^([A-Za-z0-9]+)$/);
    return match?.[1] ?? null;
}
