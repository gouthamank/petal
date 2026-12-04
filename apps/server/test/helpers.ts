import { PROTOCOL, PROTOCOL_HEADER, type Ready } from '@petal/protocol';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { sql } from 'drizzle-orm';
import { buildApp, type App } from '#server/app';
import { loadEnv } from '#server/env';
import type { Mail } from '#server/services/mailer';
import { TEST_DATABASE_URL } from './global-setup';

export interface TestApp {
    app: App;
    mails: Mail[];
    logs: string[];
    url: string;
    close(): Promise<void>;
    reset(): Promise<void>;
}

export async function createTestApp(overrides: Record<string, string> = {}): Promise<TestApp> {
    const mails: Mail[] = [];
    const env = loadEnv({
        NODE_ENV: 'test',
        DATABASE_URL: TEST_DATABASE_URL,
        BETTER_AUTH_SECRET: 'test-secret-test-secret-test-secret!!',
        STORAGE_DIR: await mkdtemp(join(tmpdir(), 'petal-storage-')),
        RTC_WORKERS: '1',
        VOICE_RESUME_GRACE_MS: '0',
        // Most tests talk to the API without a client protocol; version.test.ts turns the gate on.
        MIN_PROTOCOL_OVERRIDE: '0',
        RATE_LIMITS: 'off',
        ...overrides,
    });
    const logs: string[] = [];
    const app = await buildApp(env, {
        mailer: { send: async (m) => void mails.push(m) },
        logLines: logs,
    });
    await app.http.listen({ port: 0, host: '127.0.0.1' });
    const { port } = app.http.server.address() as AddressInfo;
    return {
        app,
        mails,
        logs,
        url: `http://127.0.0.1:${port}`,
        close: () => app.http.close(),
        async reset() {
            mails.length = 0;
            logs.length = 0;
            await app.db.execute(sql`TRUNCATE "user", "verification", "channels" CASCADE`);
        },
    };
}

const client = { [PROTOCOL_HEADER]: String(PROTOCOL) };

export const linkIn = (mail: Mail) => {
    const match = mail.text.match(/https?:\/\/\S+/);
    if (!match) throw new Error(`No link in mail: ${mail.text}`);
    const url = new URL(match[0]);
    return url.pathname + url.search;
};

export async function signUpVerified(
    t: TestApp,
    email = 'ada@example.com',
    password = 'correct-horse',
    name = 'Ada',
) {
    await t.app.http.inject({
        method: 'POST',
        url: '/api/auth/sign-up/email',
        headers: client,
        payload: { email, password, name },
    });
    const mail = t.mails.find((m) => m.to === email);
    await t.app.http.inject({ method: 'GET', url: linkIn(mail!) });
    const res = await t.app.http.inject({
        method: 'POST',
        url: '/api/auth/sign-in/email',
        headers: client,
        payload: { email, password },
    });
    const token = res.headers['set-auth-token'];
    if (typeof token !== 'string') throw new Error(`Sign-in failed: ${res.statusCode} ${res.body}`);
    return token;
}

export interface TestUser {
    id: string;
    token: string;
    headers: { authorization: string; [PROTOCOL_HEADER]: string };
}

export async function createUser(t: TestApp, name: string): Promise<TestUser> {
    const email = `${name.toLowerCase()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
    const token = await signUpVerified(t, email, 'correct-horse', name);
    const headers = { authorization: `Bearer ${token}`, ...client };
    const me = await t.app.http.inject({ method: 'GET', url: '/api/me', headers });
    return { id: me.json().id, token, headers };
}

// A null protocol connects like a client built before versioning.
export async function openSocket(t: TestApp, token: string, protocol: number | null = PROTOCOL) {
    const { io } = await import('socket.io-client');
    const socket = io(t.url, {
        transports: ['websocket'],
        auth: protocol === null ? { token } : { token, protocol },
        reconnection: false,
    });
    const ready = await new Promise<Ready>((resolve, reject) => {
        socket.once('ready', resolve);
        socket.once('connect_error', reject);
    });
    const events: Array<[string, unknown]> = [];
    socket.onAny((event: string, payload: unknown) => events.push([event, payload]));
    const next = (event: string) => new Promise<unknown>((resolve) => socket.once(event, resolve));
    return { socket, events, next, ready };
}
