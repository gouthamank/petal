import postgres from 'postgres';

const admin = postgres('postgres://petal:petal@localhost:5432/postgres', { onnotice: () => {} });
await admin.unsafe('DROP DATABASE IF EXISTS petal_e2e WITH (FORCE)');
await admin.unsafe('CREATE DATABASE petal_e2e');
await admin.end();
