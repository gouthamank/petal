import { resolve } from 'node:path';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import * as schema from './schema';

export function createDb(url: string) {
    const client = postgres(url, { onnotice: () => {} });
    const db = drizzle(client, { schema });
    return {
        db,
        migrate: () => migrate(db, { migrationsFolder: resolve('drizzle') }),
        close: () => client.end(),
    };
}

export type Db = ReturnType<typeof createDb>['db'];
export { schema };
