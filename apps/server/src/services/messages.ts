import { and, desc, eq, inArray, isNull, lt, sql } from 'drizzle-orm';
import {
    has,
    mentionedIds,
    MESSAGE_PAGE_SIZE,
    PENDING_UPLOAD_BYTES_MAX,
    PENDING_UPLOADS_MAX,
    type Attachment,
    type ChannelRead,
    type Message,
    type MessagePage,
    type Reaction,
    type ThreadSummary,
} from '@petal/protocol';
import { schema, type Db } from '#server/db';
import { AppError } from '#server/errors';
import { rooms } from '#server/socket/realtime';
import type { DmService } from './dms';
import { FILES_PREFIX } from './storage';
import type { PermissionService } from './permissions';
import { uuidv7 } from './uuidv7';
import { strings } from '@petal/strings';
import type { FriendService } from './friends';

const { messages, reactions, attachments, channelReads, channels, serverMembers, user } = schema;

const MAX_DISTINCT_REACTIONS = 20;
const THREAD_FACES = 3;
const REPLY_SNIPPET = 140;

type MessageRow = typeof messages.$inferSelect;
type AttachmentRow = typeof attachments.$inferSelect;

const toAttachment = (a: AttachmentRow): Attachment => ({
    id: a.id,
    name: a.name,
    size: a.size,
    mime: a.mime,
    url: `${FILES_PREFIX}${a.key.split('/').map(encodeURIComponent).join('/')}`,
});

export function createMessageService(
    db: Db,
    permissions: PermissionService,
    dms: DmService,
    friends: FriendService,
) {
    async function channelFor(channelId: string, userId: string) {
        const [channel] = await db.select().from(channels).where(eq(channels.id, channelId));
        if (!channel) throw new AppError('NOT_FOUND', 'Channel not found');
        if (channel.type === 'dm') {
            const { participantIds } = await dms.requireParticipant(channelId, userId);
            return {
                channel,
                perms: null,
                participantIds,
                audience: participantIds.map(rooms.user),
            };
        }
        const { permissions: perms } = await permissions.requireChannel(channelId, userId);
        return { channel, perms, participantIds: null, audience: [rooms.channel(channel.id)] };
    }

    async function readsFor(userId: string, visible: string[]): Promise<ChannelRead[]> {
        if (!visible.length) return [];
        const rows = await db
            .select({
                channelId: channels.id,
                lastReadId: channelReads.lastReadId,
                lastMessageId: sql<string | null>`max(${messages.id}::text)`,
            })
            .from(channels)
            .leftJoin(
                channelReads,
                and(eq(channelReads.channelId, channels.id), eq(channelReads.userId, userId)),
            )
            .leftJoin(messages, and(eq(messages.channelId, channels.id), isNull(messages.threadId)))
            .where(and(inArray(channels.id, visible), eq(channels.type, 'text')))
            .groupBy(channels.id, channelReads.lastReadId);
        const counts = await db.execute<{ channel_id: string; count: number }>(sql`
            select m.channel_id, count(*)::int as count
            from ${messages} m
            join ${channels} c on c.id = m.channel_id
            left join ${channelReads} r on r.channel_id = m.channel_id and r.user_id = ${userId}
            where ${inArray(sql`m.channel_id`, visible)}
              and m.deleted_at is null
              and m.thread_id is null
              and ${userId} = any(m.mentions)
              and m.author_id is distinct from ${userId}
              and (r.last_read_id is null or m.id > r.last_read_id)
            group by m.channel_id
        `);
        const mentionsBy = new Map([...counts].map((c) => [c.channel_id, Number(c.count)]));
        return rows.map((r) => ({
            channelId: r.channelId,
            lastReadId: r.lastReadId,
            lastMessageId: r.lastMessageId,
            mentionCount: mentionsBy.get(r.channelId) ?? 0,
        }));
    }

    type Access = Awaited<ReturnType<typeof channelFor>>;

    const allowed = (access: Access, key: Parameters<typeof has>[1]) =>
        access.perms === null || has(access.perms, key);

    async function messageFor(messageId: string, userId: string) {
        const [row] = await db.select().from(messages).where(eq(messages.id, messageId));
        if (!row) throw new AppError('NOT_FOUND', 'Message not found');
        return { row, ...(await channelFor(row.channelId, userId)) };
    }

    async function validMentions(access: Access, content: string | null): Promise<string[]> {
        const ids = mentionedIds(content);
        if (!ids.length) return [];
        if (access.participantIds) return ids.filter((id) => access.participantIds.includes(id));
        const serverId = access.channel.serverId!;
        const rows = await db
            .select({ userId: serverMembers.userId })
            .from(serverMembers)
            .where(and(eq(serverMembers.serverId, serverId), inArray(serverMembers.userId, ids)));
        const members = new Set(rows.map((r) => r.userId));
        return ids.filter((id) => members.has(id));
    }

    async function reactionsFor(messageIds: string[]): Promise<Map<string, Reaction[]>> {
        const out = new Map<string, Reaction[]>();
        if (!messageIds.length) return out;
        const rows = await db
            .select()
            .from(reactions)
            .where(inArray(reactions.messageId, messageIds))
            .orderBy(reactions.createdAt);
        for (const r of rows) {
            const list = out.get(r.messageId) ?? [];
            const existing = list.find((x) => x.emoji === r.emoji);
            if (existing) existing.userIds.push(r.userId);
            else list.push({ emoji: r.emoji, userIds: [r.userId] });
            out.set(r.messageId, list);
        }
        return out;
    }

    async function threadsFor(rootIds: string[]): Promise<Map<string, ThreadSummary>> {
        const out = new Map<string, ThreadSummary>();
        if (!rootIds.length) return out;
        const rows = await db
            .select({
                rootId: messages.threadId,
                replyCount: sql<number>`count(*)::int`,
                lastReplyAt: sql<string>`max(${messages.createdAt})`,
                participantIds: sql<
                    string[]
                >`(array_agg(distinct ${messages.authorId}) filter (where ${messages.authorId} is not null))[1:${sql.raw(String(THREAD_FACES))}]`,
            })
            .from(messages)
            .where(and(inArray(messages.threadId, rootIds), isNull(messages.deletedAt)))
            .groupBy(messages.threadId);
        for (const r of rows) {
            if (!r.rootId) continue;
            out.set(r.rootId, {
                replyCount: Number(r.replyCount),
                lastReplyAt: new Date(r.lastReplyAt).toISOString(),
                participantIds: r.participantIds ?? [],
            });
        }
        return out;
    }

    async function hydrate(rows: MessageRow[]): Promise<Message[]> {
        if (!rows.length) return [];
        const ids = rows.map((r) => r.id);
        const replyIds = [
            ...new Set(rows.map((r) => r.replyToId).filter((id): id is string => !!id)),
        ];
        const replies = replyIds.length
            ? await db.select().from(messages).where(inArray(messages.id, replyIds))
            : [];
        const authorIds = [
            ...new Set(
                [...rows, ...replies].map((r) => r.authorId).filter((id): id is string => !!id),
            ),
        ];
        const authors = authorIds.length
            ? await db
                  .select({ id: user.id, name: user.name, image: user.image })
                  .from(user)
                  .where(inArray(user.id, authorIds))
            : [];
        const authorById = new Map(authors.map((a) => [a.id, a]));
        const replyById = new Map(replies.map((r) => [r.id, r]));
        const files = await db
            .select()
            .from(attachments)
            .where(inArray(attachments.messageId, ids));
        const reactionsById = await reactionsFor(ids);
        const threads = await threadsFor(rows.filter((r) => !r.threadId).map((r) => r.id));

        return rows.map((r) => {
            const author = r.authorId ? authorById.get(r.authorId) : undefined;
            const reply = r.replyToId ? replyById.get(r.replyToId) : undefined;
            const replyAuthor = reply?.authorId ? authorById.get(reply.authorId) : undefined;
            return {
                id: r.id,
                channelId: r.channelId,
                threadId: r.threadId,
                thread: threads.get(r.id) ?? null,
                authorId: r.authorId,
                authorName: author?.name ?? 'deleted user',
                authorImage: author?.image ?? null,
                content: r.deletedAt ? null : r.content,
                mentions: r.deletedAt ? [] : r.mentions,
                replyTo: reply
                    ? {
                          id: reply.id,
                          authorId: reply.authorId,
                          authorName: replyAuthor?.name ?? 'deleted user',
                          content: reply.deletedAt
                              ? null
                              : (reply.content ?? '').slice(0, REPLY_SNIPPET),
                      }
                    : null,
                attachments: r.deletedAt
                    ? []
                    : files.filter((f) => f.messageId === r.id).map(toAttachment),
                reactions: r.deletedAt ? [] : (reactionsById.get(r.id) ?? []),
                editedAt: r.editedAt?.toISOString() ?? null,
                deletedAt: r.deletedAt?.toISOString() ?? null,
                createdAt: r.createdAt.toISOString(),
                nonce: r.nonce,
            };
        });
    }

    async function one(messageId: string): Promise<Message> {
        const [row] = await db.select().from(messages).where(eq(messages.id, messageId));
        return (await hydrate([row!]))[0]!;
    }

    return {
        channelFor,

        async list(
            channelId: string,
            userId: string,
            before?: string,
            limit = MESSAGE_PAGE_SIZE,
        ): Promise<MessagePage> {
            await channelFor(channelId, userId);
            const take = Math.min(Math.max(limit, 1), 100);
            const rows = await db
                .select()
                .from(messages)
                .where(
                    and(
                        eq(messages.channelId, channelId),
                        isNull(messages.threadId),
                        before ? lt(messages.id, before) : undefined,
                    ),
                )
                .orderBy(desc(messages.id))
                .limit(take + 1);
            const hasMore = rows.length > take;
            return { messages: await hydrate(rows.slice(0, take).reverse()), hasMore };
        },

        async thread(
            rootId: string,
            userId: string,
            before?: string,
            limit = MESSAGE_PAGE_SIZE,
        ): Promise<MessagePage & { root: Message }> {
            const { row } = await messageFor(rootId, userId);
            if (row.threadId) throw new AppError('BAD_REQUEST', 'That message is inside a thread');
            const take = Math.min(Math.max(limit, 1), 100);
            const rows = await db
                .select()
                .from(messages)
                .where(
                    and(
                        eq(messages.threadId, rootId),
                        before ? lt(messages.id, before) : undefined,
                    ),
                )
                .orderBy(desc(messages.id))
                .limit(take + 1);
            return {
                root: await one(rootId),
                messages: await hydrate(rows.slice(0, take).reverse()),
                hasMore: rows.length > take,
            };
        },

        async send(
            userId: string,
            input: {
                channelId: string;
                content: string;
                replyToId?: string | null;
                threadId?: string | null;
                attachmentIds: string[];
                nonce?: string;
            },
        ): Promise<{
            message: Message;
            root: Message | null;
            audience: string[];
            revealed: string[];
            duplicate: boolean;
        }> {
            const access = await channelFor(input.channelId, userId);
            const nonce = input.nonce ?? null;
            const earlier = async () => {
                if (!nonce) return null;
                const [row] = await db
                    .select({ id: messages.id, channelId: messages.channelId })
                    .from(messages)
                    .where(and(eq(messages.authorId, userId), eq(messages.nonce, nonce)));
                if (!row) return null;
                if (row.channelId !== access.channel.id)
                    throw new AppError('CONFLICT', 'That message was already sent elsewhere');
                const message = await one(row.id);
                return {
                    message,
                    root: message.threadId ? await one(message.threadId) : null,
                    audience: access.audience,
                    revealed: [],
                    duplicate: true,
                };
            };
            const repeat = await earlier();
            if (repeat) return repeat;
            const { channel } = access;
            if (channel.dmKey) {
                const other = access.participantIds?.find((id) => id !== userId);
                if (other && (await friends.blockedEither(userId, other))) {
                    throw new AppError('FORBIDDEN', strings.friends.errors.notAcceptingMessages);
                }
            }
            if (channel.type === 'voice')
                throw new AppError('BAD_REQUEST', 'Messages can only be sent in text channels');
            if (!allowed(access, 'sendMessages'))
                throw new AppError('FORBIDDEN', 'You cannot send messages in this channel');
            if (input.attachmentIds.length && !allowed(access, 'attachFiles'))
                throw new AppError('FORBIDDEN', 'You cannot attach files in this channel');
            const threadId = input.threadId ?? null;
            if (threadId) {
                const [root] = await db.select().from(messages).where(eq(messages.id, threadId));
                if (root?.channelId !== channel.id || root.threadId)
                    throw new AppError('BAD_REQUEST', 'Thread not found');
                if (root.deletedAt) throw new AppError('BAD_REQUEST', 'Message was deleted');
            }
            if (input.replyToId) {
                const [parent] = await db
                    .select({ channelId: messages.channelId, threadId: messages.threadId })
                    .from(messages)
                    .where(eq(messages.id, input.replyToId));
                if (parent?.channelId !== channel.id || parent.threadId !== threadId)
                    throw new AppError('BAD_REQUEST', 'Reply target not found');
            }
            const id = uuidv7();
            const mentions = await validMentions(access, input.content);
            const inserted = await db.transaction(async (tx) => {
                if (input.attachmentIds.length) {
                    const owned = await tx
                        .select({ id: attachments.id })
                        .from(attachments)
                        .where(
                            and(
                                inArray(attachments.id, input.attachmentIds),
                                eq(attachments.uploaderId, userId),
                                eq(attachments.channelId, channel.id),
                                isNull(attachments.messageId),
                            ),
                        );
                    if (owned.length !== new Set(input.attachmentIds).size) {
                        throw new AppError('BAD_REQUEST', 'Attachment not found');
                    }
                }
                const rows = await tx
                    .insert(messages)
                    .values({
                        id,
                        channelId: channel.id,
                        authorId: userId,
                        content: input.content || null,
                        replyToId: input.replyToId ?? null,
                        threadId,
                        mentions,
                        nonce,
                    })
                    .onConflictDoNothing()
                    .returning({ id: messages.id });
                if (!rows.length) return false;
                if (input.attachmentIds.length) {
                    await tx
                        .update(attachments)
                        .set({ messageId: id })
                        .where(inArray(attachments.id, input.attachmentIds));
                }
                if (!threadId) {
                    await tx
                        .insert(channelReads)
                        .values({ userId, channelId: channel.id, lastReadId: id })
                        .onConflictDoUpdate({
                            target: [channelReads.userId, channelReads.channelId],
                            set: { lastReadId: id },
                        });
                }
                return true;
            });
            // A concurrent send with the same nonce won the insert.
            if (!inserted) return (await earlier())!;
            const revealed = channel.type === 'dm' ? await dms.reveal(channel.id) : [];
            return {
                message: await one(id),
                root: threadId ? await one(threadId) : null,
                audience: access.audience,
                revealed,
                duplicate: false,
            };
        },

        async edit(userId: string, messageId: string, content: string) {
            const { row, ...access } = await messageFor(messageId, userId);
            if (row.authorId !== userId)
                throw new AppError('FORBIDDEN', 'You can only edit your own messages');
            if (row.deletedAt) throw new AppError('BAD_REQUEST', 'Message was deleted');
            const mentions = await validMentions(access, content);
            await db
                .update(messages)
                .set({ content, mentions, editedAt: new Date() })
                .where(eq(messages.id, messageId));
            return { message: await one(messageId), audience: access.audience };
        },

        async remove(userId: string, messageId: string) {
            const { row, ...access } = await messageFor(messageId, userId);
            const { audience } = access;
            if (row.authorId !== userId && !(access.perms && has(access.perms, 'manageMessages'))) {
                throw new AppError('FORBIDDEN', 'You cannot delete this message');
            }
            const files = await db.transaction(async (tx) => {
                await tx
                    .update(messages)
                    .set({ content: null, deletedAt: new Date() })
                    .where(eq(messages.id, messageId));
                await tx.delete(reactions).where(eq(reactions.messageId, messageId));
                return tx
                    .delete(attachments)
                    .where(eq(attachments.messageId, messageId))
                    .returning({ key: attachments.key });
            });
            return {
                channelId: row.channelId,
                threadId: row.threadId,
                root: row.threadId ? await one(row.threadId) : null,
                audience,
                fileKeys: files.map((f) => f.key),
            };
        },

        async toggleReaction(userId: string, messageId: string, emoji: string) {
            const { row, ...access } = await messageFor(messageId, userId);
            const { audience } = access;
            if (row.deletedAt) throw new AppError('BAD_REQUEST', 'Message was deleted');
            const where = and(
                eq(reactions.messageId, messageId),
                eq(reactions.userId, userId),
                eq(reactions.emoji, emoji),
            );
            const [existing] = await db.select().from(reactions).where(where);
            if (existing) {
                await db.delete(reactions).where(where);
            } else {
                if (!allowed(access, 'addReactions'))
                    throw new AppError('FORBIDDEN', 'You cannot add reactions in this channel');
                const current = (await reactionsFor([messageId])).get(messageId) ?? [];
                if (
                    !current.some((r) => r.emoji === emoji) &&
                    current.length >= MAX_DISTINCT_REACTIONS
                ) {
                    throw new AppError(
                        'BAD_REQUEST',
                        'Too many different reactions on this message',
                    );
                }
                await db.insert(reactions).values({ messageId, userId, emoji });
            }
            const list = (await reactionsFor([messageId])).get(messageId) ?? [];
            return { reactions: list, channelId: row.channelId, threadId: row.threadId, audience };
        },

        async markRead(userId: string, channelId: string, messageId: string) {
            await channelFor(channelId, userId);
            await db
                .insert(channelReads)
                .values({ userId, channelId, lastReadId: messageId })
                .onConflictDoUpdate({
                    target: [channelReads.userId, channelReads.channelId],
                    set: {
                        lastReadId: sql`greatest(${channelReads.lastReadId}, excluded.last_read_id)`,
                    },
                });
        },

        async reads(serverId: string, userId: string): Promise<ChannelRead[]> {
            return readsFor(userId, await permissions.visibleChannelIds(serverId, userId));
        },

        readsFor,

        async checkUploadAllowed(userId: string, size?: number) {
            const [row] = await db
                .select({
                    count: sql<number>`count(*)::int`,
                    bytes: sql<string>`coalesce(sum(${attachments.size}), 0)`,
                })
                .from(attachments)
                .where(and(eq(attachments.uploaderId, userId), isNull(attachments.messageId)));
            const count = Number(row?.count ?? 0);
            const bytes = Number(row?.bytes ?? 0);
            if (count >= PENDING_UPLOADS_MAX) {
                throw new AppError(
                    'CONFLICT',
                    'Too many unsent uploads. Send or remove some first.',
                );
            }
            if (size !== undefined && bytes + size > PENDING_UPLOAD_BYTES_MAX) {
                throw new AppError(
                    'CONFLICT',
                    'Unsent uploads are over 250 MB. Send or remove some first.',
                );
            }
        },

        async deletePendingAttachment(userId: string, attachmentId: string): Promise<string> {
            const [row] = await db
                .delete(attachments)
                .where(
                    and(
                        eq(attachments.id, attachmentId),
                        eq(attachments.uploaderId, userId),
                        isNull(attachments.messageId),
                    ),
                )
                .returning({ key: attachments.key });
            if (!row) throw new AppError('NOT_FOUND', 'Upload not found');
            return row.key;
        },

        async sweepOrphans(olderThanMs: number): Promise<string[]> {
            const rows = await db
                .delete(attachments)
                .where(
                    and(
                        isNull(attachments.messageId),
                        lt(attachments.createdAt, new Date(Date.now() - olderThanMs)),
                    ),
                )
                .returning({ key: attachments.key });
            return rows.map((r) => r.key);
        },

        async createAttachment(
            userId: string,
            channelId: string,
            file: { key: string; name: string; size: number; mime: string },
        ): Promise<Attachment> {
            const [row] = await db
                .insert(attachments)
                .values({ uploaderId: userId, channelId, ...file })
                .returning();
            return toAttachment(row!);
        },
    };
}

export type MessageService = ReturnType<typeof createMessageService>;
