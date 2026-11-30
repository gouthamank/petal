import { randomInt } from 'node:crypto';
import { and, eq, ne, sql } from 'drizzle-orm';
import { suggestUsername, USERNAME_MAX } from '@petal/protocol';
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

    return { taken, generate, rename };
}

export type Usernames = ReturnType<typeof createUsernames>;
