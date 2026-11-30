import { vi } from 'vitest';
import type { Me } from '@petal/protocol';
import { ApiError, createApi, type Api } from '#app/lib/api';
import type { PetalAuth } from '#app/lib/auth';
import { createTokenStore } from '#app/lib/tokens';
import type { Platform } from '#app/platform/types';

export const platform: Platform = {
    kind: 'web',
    serverUrl: '',
    os: 'mac',
    auth: { mode: 'cookie' },
    router: 'browser',
    openExternal: () => {},
};

export const ada: Me = {
    id: 'u1',
    name: 'Ada',
    username: 'ada',
    email: 'ada@example.com',
    image: null,
    emailVerified: true,
    status: 'online',
    statusText: null,
    privacy: { dmPolicy: 'servers', friendRequestPolicy: 'everyone', activityPolicy: 'friends' },
};

export type Routes = Record<string, unknown | (() => unknown)>;

const defaults: Routes = {
    'GET /api/dms': [],
    'GET /api/contacts': [],
    'GET /api/friends': [],
    'GET /api/blocks': [],
};

export function fakeApi(overrides: Routes): Api {
    const routes = { ...defaults, ...overrides };
    const api = createApi(platform, createTokenStore(platform));
    const resolve = async (method: string, path: string) => {
        const key = `${method} ${path}`;
        if (!(key in routes)) throw new Error(`unexpected ${key}`);
        const value = routes[key];
        const result = typeof value === 'function' ? (value as () => unknown)() : value;
        if (result instanceof ApiError) throw result;
        return result;
    };
    return {
        ...api,
        get: ((path: string) => resolve('GET', path)) as Api['get'],
        post: ((path: string) => resolve('POST', path)) as Api['post'],
        patch: ((path: string) => resolve('PATCH', path)) as Api['patch'],
        put: ((path: string) => resolve('PUT', path)) as Api['put'],
        delete: ((path: string) => resolve('DELETE', path)) as Api['delete'],
    };
}

export const unauthorized = () => new ApiError(401, 'UNAUTHORIZED', 'Sign in required');

export type AckHandler = (payload: never) => unknown;

export class FakeSocket {
    handlers = new Map<string, Array<(payload: unknown) => void>>();
    emitted: Array<[string, unknown]> = [];
    acks: Record<string, AckHandler> = {};
    connected = true;
    on(event: string, handler: (payload: unknown) => void) {
        this.handlers.set(event, [...(this.handlers.get(event) ?? []), handler]);
        return this;
    }
    off(event: string, handler: (payload: unknown) => void) {
        this.handlers.set(
            event,
            (this.handlers.get(event) ?? []).filter((h) => h !== handler),
        );
        return this;
    }
    close() {}
    timeout() {
        return this;
    }
    async emitWithAck(event: string, payload: unknown) {
        this.emitted.push([event, payload]);
        const handler = this.acks[event];
        return handler
            ? { ok: true, data: await handler(payload as never) }
            : { ok: true, data: {} };
    }
    fire(event: string, payload?: unknown) {
        for (const handler of this.handlers.get(event) ?? []) handler(payload);
    }
}

export const fakeAuth = (overrides: object = {}) => overrides as unknown as PetalAuth;

export const sockets: FakeSocket[] = [];

export function mockSocketModule() {
    return {
        createSocket: vi.fn(() => {
            const socket = new FakeSocket();
            sockets.push(socket);
            return socket;
        }),
    };
}
