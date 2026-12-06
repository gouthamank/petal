import { z } from 'zod';
import { strings } from '@petal/strings';

export const MESSAGE_MAX_LENGTH = 4000;
export const ATTACHMENT_MAX_BYTES = 25 * 1024 * 1024;
export const ATTACHMENTS_PER_MESSAGE = 10;
export const PENDING_UPLOADS_MAX = 20;
export const PENDING_UPLOAD_BYTES_MAX = 250 * 1024 * 1024;
export const MESSAGE_PAGE_SIZE = 50;
export const REACTION_MAX_LENGTH = 32;

export const attachmentSchema = z.object({
    id: z.string(),
    name: z.string(),
    size: z.number().int(),
    mime: z.string(),
    url: z.string(),
});
export type Attachment = z.infer<typeof attachmentSchema>;

export const reactionSchema = z.object({
    emoji: z.string(),
    userIds: z.array(z.string()),
});
export type Reaction = z.infer<typeof reactionSchema>;

export const replyPreviewSchema = z.object({
    id: z.string(),
    authorId: z.string().nullable(),
    authorName: z.string(),
    content: z.string().nullable(),
});
export type ReplyPreview = z.infer<typeof replyPreviewSchema>;

export const threadSummarySchema = z.object({
    replyCount: z.number().int(),
    lastReplyAt: z.string(),
    participantIds: z.array(z.string()),
});
export type ThreadSummary = z.infer<typeof threadSummarySchema>;

export const messageSchema = z.object({
    id: z.string(),
    channelId: z.string(),
    threadId: z.string().nullable(),
    thread: threadSummarySchema.nullable(),
    authorId: z.string().nullable(),
    authorName: z.string(),
    authorImage: z.string().nullable(),
    content: z.string().nullable(),
    replyTo: replyPreviewSchema.nullable(),
    mentions: z.array(z.string()),
    attachments: z.array(attachmentSchema),
    reactions: z.array(reactionSchema),
    editedAt: z.string().nullable(),
    deletedAt: z.string().nullable(),
    createdAt: z.string(),
    // Echoes the sender's nonce so their client can match it to the pending copy.
    nonce: z.string().nullable().optional(),
});
export type Message = z.infer<typeof messageSchema>;

export const messagePageSchema = z.object({
    messages: z.array(messageSchema),
    hasMore: z.boolean(),
});
export type MessagePage = z.infer<typeof messagePageSchema>;

export const channelReadSchema = z.object({
    channelId: z.string(),
    lastReadId: z.string().nullable(),
    lastMessageId: z.string().nullable(),
    mentionCount: z.number().int(),
});
export type ChannelRead = z.infer<typeof channelReadSchema>;

const content = z.string().trim().max(MESSAGE_MAX_LENGTH);

export const sendMessageInput = z
    .object({
        channelId: z.string(),
        content: content.default(''),
        replyToId: z.string().nullable().optional(),
        threadId: z.string().nullable().optional(),
        attachmentIds: z.array(z.string()).max(ATTACHMENTS_PER_MESSAGE).default([]),
        // Client key for the send: a retry with the same nonce returns the first message.
        nonce: z.string().min(8).max(64).optional(),
    })
    .refine((m) => m.content.length > 0 || m.attachmentIds.length > 0, {
        message: strings.errors.validation.messageEmpty,
    });
export type SendMessageInput = z.input<typeof sendMessageInput>;

export const editMessageInput = z.object({
    messageId: z.string(),
    content: content.min(1, strings.errors.validation.messageEmpty),
});

export const reactionInput = z.object({
    messageId: z.string(),
    emoji: z.string().trim().min(1).max(REACTION_MAX_LENGTH),
});

const MENTION = /<@([A-Za-z0-9_-]+)>/g;

export const mentionToken = (userId: string) => `<@${userId}>`;

export function mentionedIds(content: string | null | undefined): string[] {
    return [...new Set([...(content ?? '').matchAll(MENTION)].map((m) => m[1]!))];
}

export function replaceMentions(content: string, render: (userId: string) => string): string {
    return content.replace(MENTION, (_, id: string) => render(id));
}

// UUIDv7 strings sort by creation time, so plain string comparison orders messages.
export const isAfter = (a: string | null | undefined, b: string | null | undefined) =>
    !!a && (!b || a > b);
