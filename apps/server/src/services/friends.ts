import { and, eq, inArray, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Friend, UserSummary } from '@petal/protocol';
import { strings } from '@petal/strings';
import { schema, type Db } from '#server/db';
import { AppError } from '#server/errors';

const { friendships, blocks, user, serverMembers } = schema;
const s = strings.friends.errors;

const pair = (a: string, b: string): [string, string] => (a < b ? [a, b] : [b, a]);
const summary = { userId: user.id, name: user.name, username: user.username, image: user.image };

export function createFriendService(db: Db) {
    async function row(a: string, b: string) {
        const [low, high] = pair(a, b);
        const [found] = await db
            .select()
            .from(friendships)
            .where(and(eq(friendships.userLow, low), eq(friendships.userHigh, high)));
        return found;
    }

    async function blockedEither(a: string, b: string): Promise<boolean> {
        const [found] = await db
            .select({ id: blocks.blockerId })
            .from(blocks)
            .where(
                or(
                    and(eq(blocks.blockerId, a), eq(blocks.blockedId, b)),
                    and(eq(blocks.blockerId, b), eq(blocks.blockedId, a)),
                ),
            )
            .limit(1);
        return !!found;
    }

    async function blockRelatedIds(userId: string): Promise<string[]> {
        const rows = await db
            .select({ blocker: blocks.blockerId, blocked: blocks.blockedId })
            .from(blocks)
            .where(or(eq(blocks.blockerId, userId), eq(blocks.blockedId, userId)));
        return rows.map((r) => (r.blocker === userId ? r.blocked : r.blocker));
    }

    async function sharesServer(a: string, b: string): Promise<boolean> {
        const theirs = alias(serverMembers, 'theirs');
        const [found] = await db
            .select({ id: serverMembers.serverId })
            .from(serverMembers)
            .innerJoin(theirs, eq(theirs.serverId, serverMembers.serverId))
            .where(and(eq(serverMembers.userId, a), eq(theirs.userId, b)))
            .limit(1);
        return !!found;
    }

    async function mutualFriend(a: string, b: string): Promise<boolean> {
        const [mine, theirs] = await Promise.all([friendIds(a), friendIds(b)]);
        const set = new Set(mine);
        return theirs.some((id) => set.has(id));
    }

    async function friendIds(userId: string): Promise<string[]> {
        const rows = await db
            .select({ low: friendships.userLow, high: friendships.userHigh })
            .from(friendships)
            .where(
                and(
                    eq(friendships.accepted, true),
                    or(eq(friendships.userLow, userId), eq(friendships.userHigh, userId)),
                ),
            );
        return rows.map((r) => (r.low === userId ? r.high : r.low));
    }

    async function relatedIds(userId: string): Promise<string[]> {
        const rows = await db
            .select({ low: friendships.userLow, high: friendships.userHigh })
            .from(friendships)
            .where(or(eq(friendships.userLow, userId), eq(friendships.userHigh, userId)));
        return rows.map((r) => (r.low === userId ? r.high : r.low));
    }

    type Other = UserSummary & { activityPolicy: string };
    const other = { ...summary, activityPolicy: user.activityPolicy };

    function toFriend(viewerId: string, r: typeof friendships.$inferSelect, o: Other): Friend {
        const { activityPolicy, ...person } = o;
        return {
            user: person,
            status: r.accepted ? 'friend' : r.requesterId === viewerId ? 'outgoing' : 'incoming',
            since: (r.acceptedAt ?? r.createdAt).toISOString(),
            sharesActivity: r.accepted && activityPolicy === 'friends',
        };
    }

    async function list(userId: string): Promise<Friend[]> {
        const rows = await db
            .select()
            .from(friendships)
            .where(or(eq(friendships.userLow, userId), eq(friendships.userHigh, userId)));
        if (!rows.length) return [];
        const otherOf = (r: (typeof rows)[number]) =>
            r.userLow === userId ? r.userHigh : r.userLow;
        const people = await db
            .select(other)
            .from(user)
            .where(inArray(user.id, rows.map(otherOf)));
        const byId = new Map(people.map((p) => [p.userId, p]));
        return rows
            .filter((r) => byId.has(otherOf(r)))
            .map((r) => toFriend(userId, r, byId.get(otherOf(r))!))
            .sort((a, b) => a.user.name.localeCompare(b.user.name));
    }

    async function friendFor(viewerId: string, otherId: string): Promise<Friend | null> {
        const found = await row(viewerId, otherId);
        if (!found) return null;
        const [person] = await db.select(other).from(user).where(eq(user.id, otherId));
        return person ? toFriend(viewerId, found, person) : null;
    }

    return {
        friendIds,
        relatedIds,
        sharesServer,
        blockedEither,
        blockRelatedIds,
        list,
        friendFor,

        async request(
            userId: string,
            username: string,
        ): Promise<{ otherId: string; accepted: boolean }> {
            const handle = username.replace(/^@/, '').toLowerCase();
            const [target] = await db
                .select({ id: user.id, policy: user.friendRequestPolicy })
                .from(user)
                .where(sql`lower(${user.username}) = ${handle}`);
            if (!target) throw new AppError('NOT_FOUND', s.notFound);
            // Same answer a closed request setting gives, so it doesn't prove a block.
            if (await blockedEither(userId, target.id)) {
                throw new AppError('FORBIDDEN', s.notAcceptingRequests);
            }
            if (target.id === userId) throw new AppError('BAD_REQUEST', s.self);
            const existing = await row(userId, target.id);
            if (existing?.accepted) throw new AppError('CONFLICT', s.already);
            if (existing && existing.requesterId === userId)
                throw new AppError('CONFLICT', s.pending);
            const [low, high] = pair(userId, target.id);
            if (!existing) {
                const allowed =
                    target.policy === 'everyone' ||
                    (target.policy === 'servers' && (await sharesServer(userId, target.id))) ||
                    (target.policy === 'friendsOfFriends' &&
                        (await mutualFriend(userId, target.id)));
                if (!allowed) throw new AppError('FORBIDDEN', s.notAcceptingRequests);
            }
            if (existing) {
                await db
                    .update(friendships)
                    .set({ accepted: true, acceptedAt: new Date() })
                    .where(and(eq(friendships.userLow, low), eq(friendships.userHigh, high)));
                return { otherId: target.id, accepted: true };
            }
            await db
                .insert(friendships)
                .values({ userLow: low, userHigh: high, requesterId: userId });
            return { otherId: target.id, accepted: false };
        },

        async accept(userId: string, otherId: string): Promise<void> {
            const existing = await row(userId, otherId);
            if (!existing || existing.accepted || existing.requesterId !== otherId) {
                throw new AppError('NOT_FOUND', s.noRequest);
            }
            const [low, high] = pair(userId, otherId);
            await db
                .update(friendships)
                .set({ accepted: true, acceptedAt: new Date() })
                .where(and(eq(friendships.userLow, low), eq(friendships.userHigh, high)));
        },

        async remove(userId: string, otherId: string): Promise<boolean> {
            const [low, high] = pair(userId, otherId);
            const removed = await db
                .delete(friendships)
                .where(and(eq(friendships.userLow, low), eq(friendships.userHigh, high)))
                .returning({ low: friendships.userLow });
            return removed.length > 0;
        },

        async block(userId: string, otherId: string): Promise<void> {
            if (userId === otherId) throw new AppError('BAD_REQUEST', s.blockSelf);
            const [exists] = await db
                .select({ id: user.id })
                .from(user)
                .where(eq(user.id, otherId));
            if (!exists) throw new AppError('NOT_FOUND', s.notFound);
            await db
                .insert(blocks)
                .values({ blockerId: userId, blockedId: otherId })
                .onConflictDoNothing();
            const [low, high] = pair(userId, otherId);
            await db
                .delete(friendships)
                .where(and(eq(friendships.userLow, low), eq(friendships.userHigh, high)));
        },

        async unblock(userId: string, otherId: string): Promise<void> {
            await db
                .delete(blocks)
                .where(and(eq(blocks.blockerId, userId), eq(blocks.blockedId, otherId)));
        },

        async blocked(userId: string): Promise<UserSummary[]> {
            return db
                .select(summary)
                .from(blocks)
                .innerJoin(user, eq(user.id, blocks.blockedId))
                .where(eq(blocks.blockerId, userId))
                .orderBy(user.name);
        },
    };
}

export type FriendService = ReturnType<typeof createFriendService>;
