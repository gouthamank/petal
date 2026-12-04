import { eq, inArray, isNull, and, sql } from 'drizzle-orm';
import type { Attachment, Message, Reaction, ThreadSummary } from '@petal/protocol';
import { schema, type Db } from '#server/db';
import { FILES_PREFIX } from '#server/services/storage';

const { messages, reactions, attachments, user } = schema;

const THREAD_FACES = 3;
const REPLY_SNIPPET = 140;

export type MessageRow = typeof messages.$inferSelect;
type AttachmentRow = typeof attachments.$inferSelect;

export const toAttachment = (a: AttachmentRow): Attachment => ({
    id: a.id,
    name: a.name,
    size: a.size,
    mime: a.mime,
    url: `${FILES_PREFIX}${a.key.split('/').map(encodeURIComponent).join('/')}`,
});

// Turns message rows into what clients get: authors, reply previews, files, reactions and thread summaries.
export function createHydrator(db: Db) {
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

    return { hydrate, one, reactionsFor };
}
