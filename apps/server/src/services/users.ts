import { randomInt } from 'node:crypto';
import { and, eq, ne, sql } from 'drizzle-orm';
import { suggestUsername, USERNAME_MAX, type Privacy } from '@petal/protocol';
import { schema, type Db } from '#server/db';

export function createUsernames(db: Db) {
    async function taken(username: string, exceptUserId?: string): Promise<boolean> {
        const lower = sql`lower(${schema.user.username}) = ${username.toLowerCase()}`;
        const [row] = await db
            .select({ id: schema.user.id })
            .from(schema.user)
            .where(exceptUserId ? and(lower, ne(schema.user.id, exceptUserId)) : lower)
            .limit(1);
        return !!row;
    }

    async function generate(source: string): Promise<string> {
        const base = suggestUsername(source);
        if (!(await taken(base))) return base;
        for (let i = 0; i < 20; i++) {
            const candidate = `${base.slice(0, USERNAME_MAX - 5)}${randomInt(1000, 99999)}`;
            if (!(await taken(candidate))) return candidate;
        }
        return `user${randomInt(1e7, 1e8)}`;
    }

    async function rename(userId: string, username: string): Promise<void> {
        await db
            .update(schema.user)
            .set({ username, usernameChangedAt: new Date() })
            .where(eq(schema.user.id, userId));
    }

    async function privacyOf(userId: string): Promise<Privacy> {
        const [row] = await db
            .select({
                dmPolicy: schema.user.dmPolicy,
                friendRequestPolicy: schema.user.friendRequestPolicy,
                activityPolicy: schema.user.activityPolicy,
            })
            .from(schema.user)
            .where(eq(schema.user.id, userId));
        return (
            row ?? {
                dmPolicy: 'servers',
                friendRequestPolicy: 'everyone',
                activityPolicy: 'friends',
            }
        );
    }

    async function updatePrivacy(userId: string, patch: Partial<Privacy>): Promise<Privacy> {
        if (Object.keys(patch).length) {
            await db.update(schema.user).set(patch).where(eq(schema.user.id, userId));
        }
        return privacyOf(userId);
    }

    return { taken, generate, rename, privacyOf, updatePrivacy };
}

export type Usernames = ReturnType<typeof createUsernames>;
