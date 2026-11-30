import { and, eq, inArray, isNull, ne, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { GROUP_DM_MAX, type Dm, type UserSummary } from '@petal/protocol';
import { strings } from '@petal/strings';
import { schema, type Db } from '#server/db';
import { AppError } from '#server/errors';
import type { FriendService } from './friends';

const { channels, dmParticipants, serverMembers, messages, channelReads, user } = schema;

const PREVIEW_LENGTH = 120;

export function createDmService(db: Db, friends: FriendService) {
    async function participantIds(channelId: string): Promise<string[]> {
        const rows = await db
            .select({ userId: dmParticipants.userId })
            .from(dmParticipants)
            .where(eq(dmParticipants.channelId, channelId));
        return rows.map((r) => r.userId);
    }

    async function requireParticipant(channelId: string, userId: string) {
        const [channel] = await db
            .select()
            .from(channels)
            .where(and(eq(channels.id, channelId), eq(channels.type, 'dm')));
        const ids = channel ? await participantIds(channelId) : [];
        if (!channel || !ids.includes(userId))
            throw new AppError('NOT_FOUND', 'Conversation not found');
        return { channel, participantIds: ids };
    }

    async function reachableIds(userId: string): Promise<string[]> {
        const mine = alias(serverMembers, 'mine');
        const rows = await db
            .selectDistinct({ userId: serverMembers.userId })
            .from(serverMembers)
            .innerJoin(mine, eq(mine.serverId, serverMembers.serverId))
            .where(and(eq(mine.userId, userId), ne(serverMembers.userId, userId)));
        const [mutual, blocked] = await Promise.all([
            friends.friendIds(userId),
            friends.blockRelatedIds(userId),
        ]);
        const hidden = new Set(blocked);
        return [...new Set([...rows.map((r) => r.userId), ...mutual])].filter(
            (id) => !hidden.has(id),
        );
    }

    // People userId can start a DM with: reachable, and their DM setting lets userId in.
    async function contactIds(userId: string): Promise<string[]> {
        const reachable = await reachableIds(userId);
        if (!reachable.length) return [];
        const [policies, mutual] = await Promise.all([
            db
                .select({ id: user.id, policy: user.dmPolicy })
                .from(user)
                .where(inArray(user.id, reachable)),
            friends.friendIds(userId),
        ]);
        const friendSet = new Set(mutual);
        return policies
            .filter(
                (p) => p.policy === 'servers' || (p.policy === 'friends' && friendSet.has(p.id)),
            )
            .map((p) => p.id);
    }

    async function summaries(userIds: string[]): Promise<UserSummary[]> {
        if (!userIds.length) return [];
        const rows = await db
            .select({
                userId: user.id,
                name: user.name,
                username: user.username,
                image: user.image,
            })
            .from(user)
            .where(inArray(user.id, userIds))
            .orderBy(user.name);
        return rows;
    }

    async function load(userId: string, channelIds?: string[]): Promise<Dm[]> {
        const mine = await db
            .select({
                id: channels.id,
                name: channels.name,
                dmKey: channels.dmKey,
                createdAt: channels.createdAt,
            })
            .from(channels)
            .innerJoin(
                dmParticipants,
                and(eq(dmParticipants.channelId, channels.id), eq(dmParticipants.userId, userId)),
            )
            .where(
                and(
                    eq(channels.type, 'dm'),
                    channelIds
                        ? inArray(channels.id, channelIds)
                        : eq(dmParticipants.hidden, false),
                ),
            );
        if (!mine.length) return [];
        const ids = mine.map((c) => c.id);
        const people = await db
            .select({
                channelId: dmParticipants.channelId,
                userId: user.id,
                name: user.name,
                username: user.username,
                image: user.image,
            })
            .from(dmParticipants)
            .innerJoin(user, eq(user.id, dmParticipants.userId))
            .where(inArray(dmParticipants.channelId, ids))
            .orderBy(dmParticipants.joinedAt);
        const latest = await db
            .selectDistinctOn([messages.channelId], {
                channelId: messages.channelId,
                id: messages.id,
                authorId: messages.authorId,
                content: messages.content,
                deletedAt: messages.deletedAt,
                createdAt: messages.createdAt,
            })
            .from(messages)
            .where(and(inArray(messages.channelId, ids), isNull(messages.threadId)))
            .orderBy(messages.channelId, sql`${messages.id} desc`);
        const reads = await db
            .select({ channelId: channelReads.channelId, lastReadId: channelReads.lastReadId })
            .from(channelReads)
            .where(and(eq(channelReads.userId, userId), inArray(channelReads.channelId, ids)));
        const latestBy = new Map(latest.map((m) => [m.channelId, m]));
        const readBy = new Map(reads.map((r) => [r.channelId, r.lastReadId]));
        return mine
            .map((c): Dm => {
                const last = latestBy.get(c.id);
                return {
                    id: c.id,
                    kind: c.dmKey ? 'dm' : 'group',
                    name: c.name || null,
                    participants: people
                        .filter((p) => p.channelId === c.id)
                        .map(({ userId, name, username, image }) => ({
                            userId,
                            name,
                            username,
                            image,
                        })),
                    lastMessageId: last?.id ?? null,
                    lastReadId: readBy.get(c.id) ?? null,
                    activeAt: (last?.createdAt ?? c.createdAt).toISOString(),
                    preview: last
                        ? {
                              authorId: last.authorId,
                              content: last.deletedAt
                                  ? null
                                  : (last.content ?? '').slice(0, PREVIEW_LENGTH),
                              createdAt: last.createdAt.toISOString(),
                          }
                        : null,
                };
            })
            .sort((a, b) => b.activeAt.localeCompare(a.activeAt));
    }

    async function getFor(userId: string, channelId: string): Promise<Dm> {
        const [dm] = await load(userId, [channelId]);
        if (!dm) throw new AppError('NOT_FOUND', 'Conversation not found');
        return dm;
    }

    return {
        participantIds,
        requireParticipant,
        contactIds,
        getFor,

        list: (userId: string) => load(userId),

        contacts: async (userId: string) => summaries(await contactIds(userId)),

        async channelIdsFor(userId: string): Promise<string[]> {
            const rows = await db
                .select({ id: dmParticipants.channelId })
                .from(dmParticipants)
                .where(eq(dmParticipants.userId, userId));
            return rows.map((r) => r.id);
        },

        async partnerIds(userId: string): Promise<string[]> {
            const mine = alias(dmParticipants, 'mine');
            const rows = await db
                .selectDistinct({ userId: dmParticipants.userId })
                .from(dmParticipants)
                .innerJoin(mine, eq(mine.channelId, dmParticipants.channelId))
                .where(and(eq(mine.userId, userId), ne(dmParticipants.userId, userId)));
            return rows.map((r) => r.userId);
        },

        async create(
            userId: string,
            input: { userIds: string[]; name?: string },
        ): Promise<{ channelId: string; participantIds: string[]; created: boolean }> {
            const others = [...new Set(input.userIds)].filter((id) => id !== userId);
            if (!others.length) throw new AppError('BAD_REQUEST', 'Pick someone to message');
            if (others.length + 1 > GROUP_DM_MAX)
                throw new AppError(
                    'BAD_REQUEST',
                    `Group conversations hold up to ${GROUP_DM_MAX} people`,
                );
            const blocked = new Set(await friends.blockRelatedIds(userId));
            if (others.some((id) => blocked.has(id)))
                throw new AppError('FORBIDDEN', strings.friends.errors.notAcceptingMessages);
            const reachable = new Set(await reachableIds(userId));
            if (!others.every((id) => reachable.has(id)))
                throw new AppError('FORBIDDEN', strings.dms.errors.notContact);
            const contacts = new Set(await contactIds(userId));
            if (!others.every((id) => contacts.has(id)))
                throw new AppError('FORBIDDEN', strings.friends.errors.notAcceptingMessages);

            const everyone = [userId, ...others];
            if (others.length === 1) {
                const dmKey = [...everyone].sort().join(':');
                const [existing] = await db
                    .select({ id: channels.id })
                    .from(channels)
                    .where(eq(channels.dmKey, dmKey));
                if (existing) {
                    await db
                        .update(dmParticipants)
                        .set({ hidden: false })
                        .where(
                            and(
                                eq(dmParticipants.channelId, existing.id),
                                eq(dmParticipants.userId, userId),
                            ),
                        );
                    return { channelId: existing.id, participantIds: everyone, created: false };
                }
                return db.transaction(async (tx) => {
                    const [row] = await tx
                        .insert(channels)
                        .values({ type: 'dm', name: '', position: 0, dmKey })
                        .onConflictDoNothing({ target: channels.dmKey })
                        .returning({ id: channels.id });
                    if (!row)
                        throw new AppError('CONFLICT', 'Conversation was just created, try again');
                    await tx.insert(dmParticipants).values(
                        everyone.map((id) => ({
                            channelId: row.id,
                            userId: id,
                            hidden: id !== userId,
                        })),
                    );
                    return { channelId: row.id, participantIds: everyone, created: true };
                });
            }
            return db.transaction(async (tx) => {
                const [row] = await tx
                    .insert(channels)
                    .values({ type: 'dm', name: input.name ?? '', position: 0 })
                    .returning({ id: channels.id });
                await tx
                    .insert(dmParticipants)
                    .values(everyone.map((id) => ({ channelId: row!.id, userId: id })));
                return { channelId: row!.id, participantIds: everyone, created: true };
            });
        },

        async rename(userId: string, channelId: string, name: string | null) {
            const { channel, participantIds: ids } = await requireParticipant(channelId, userId);
            if (channel.dmKey)
                throw new AppError('BAD_REQUEST', 'Only group conversations have names');
            await db
                .update(channels)
                .set({ name: name ?? '' })
                .where(eq(channels.id, channelId));
            return ids;
        },

        async close(
            userId: string,
            channelId: string,
        ): Promise<{ remaining: string[]; deleted: boolean }> {
            const { channel, participantIds: ids } = await requireParticipant(channelId, userId);
            const mine = and(
                eq(dmParticipants.channelId, channelId),
                eq(dmParticipants.userId, userId),
            );
            if (channel.dmKey) {
                await db.update(dmParticipants).set({ hidden: true }).where(mine);
                return { remaining: ids, deleted: false };
            }
            const remaining = ids.filter((id) => id !== userId);
            if (!remaining.length) {
                await db.delete(channels).where(eq(channels.id, channelId));
                return { remaining, deleted: true };
            }
            await db.delete(dmParticipants).where(mine);
            return { remaining, deleted: false };
        },

        async reveal(channelId: string): Promise<string[]> {
            const rows = await db
                .update(dmParticipants)
                .set({ hidden: false })
                .where(
                    and(eq(dmParticipants.channelId, channelId), eq(dmParticipants.hidden, true)),
                )
                .returning({ userId: dmParticipants.userId });
            return rows.map((r) => r.userId);
        },
    };
}

export type DmService = ReturnType<typeof createDmService>;
