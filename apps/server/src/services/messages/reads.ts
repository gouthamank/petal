import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { ChannelRead } from '@petal/protocol';
import { schema, type Db } from '#server/db';

const { messages, channelReads, channels } = schema;

// Unread state per channel: the last message, where you read up to, and mentions of you since.
export async function readsFor(db: Db, userId: string, visible: string[]): Promise<ChannelRead[]> {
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
