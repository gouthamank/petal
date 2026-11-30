import { z } from 'zod';

export const selectableStatuses = ['online', 'idle', 'dnd', 'invisible'] as const;
export type SelectableStatus = (typeof selectableStatuses)[number];

export const presenceStatuses = ['online', 'idle', 'dnd', 'offline'] as const;
export type PresenceStatus = (typeof presenceStatuses)[number];

export const STATUS_TEXT_MAX = 80;
export const GROUP_DM_MAX = 10;

export const presenceSchema = z.object({
    userId: z.string(),
    status: z.enum(presenceStatuses),
    text: z.string().nullable(),
});
export type Presence = z.infer<typeof presenceSchema>;

export const setPresenceInput = z.object({
    status: z.enum(selectableStatuses),
    text: z.string().trim().max(STATUS_TEXT_MAX).nullable().optional(),
});

export const userSummarySchema = z.object({
    userId: z.string(),
    name: z.string(),
    username: z.string(),
    image: z.string().nullable(),
});
export type UserSummary = z.infer<typeof userSummarySchema>;

export const friendStatuses = ['friend', 'incoming', 'outgoing'] as const;
export type FriendStatus = (typeof friendStatuses)[number];

export const friendSchema = z.object({
    user: userSummarySchema,
    status: z.enum(friendStatuses),
    since: z.string(),
    sharesActivity: z.boolean(),
});
export type Friend = z.infer<typeof friendSchema>;

export const friendRequestInput = z.object({
    username: z.string().trim().min(1).max(40),
});
export type FriendRequestInput = z.infer<typeof friendRequestInput>;

export const dmSchema = z.object({
    id: z.string(),
    kind: z.enum(['dm', 'group']),
    name: z.string().nullable(),
    participants: z.array(userSummarySchema),
    lastMessageId: z.string().nullable(),
    lastReadId: z.string().nullable(),
    activeAt: z.string(),
    preview: z
        .object({
            authorId: z.string().nullable(),
            content: z.string().nullable(),
            createdAt: z.string(),
        })
        .nullable(),
});
export type Dm = z.infer<typeof dmSchema>;

export const createDmInput = z.object({
    userIds: z
        .array(z.string())
        .min(1)
        .max(GROUP_DM_MAX - 1),
    name: z.string().trim().max(48).optional(),
});
export const updateDmInput = z.object({ name: z.string().trim().max(48).nullable() });

export const dmTitle = (dm: Pick<Dm, 'name' | 'participants'>, meId: string) =>
    dm.name ??
    (dm.participants
        .filter((p) => p.userId !== meId)
        .map((p) => p.name)
        .join(', ') ||
        'just you');

export const presenceGlyph: Record<PresenceStatus, string> = {
    online: '●',
    idle: '◐',
    dnd: '⊘',
    offline: '○',
};
