import postgres from 'postgres';

export const TEST_DATABASE_URL =
    process.env.TEST_DATABASE_URL ?? 'postgres://petal:petal@localhost:5432/petal_test';

export default async function setup() {
    const url = new URL(TEST_DATABASE_URL);
    const name = url.pathname.slice(1);
    url.pathname = '/postgres';
    const admin = postgres(url.toString(), { onnotice: () => {} });
    await admin.unsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    await admin.unsafe(`CREATE DATABASE "${name}"`);
    await admin.end();
}
