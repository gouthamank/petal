import { act } from '@testing-library/react';
import { vi } from 'vitest';
import {
    PROTOCOL,
    DEFAULT_EVERYONE,
    type Channel,
    type ChannelRead,
    type Dm,
    type Friend,
    type Me,
    type Ready,
    type Role,
    type Server,
    type ServerDetail,
} from '@petal/protocol';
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

export type Routes = Record<string, unknown | ((body?: unknown) => unknown)>;

const defaults: Routes = {
    'GET /api/dms': [],
    'GET /api/contacts': [],
    'GET /api/friends': [],
    'GET /api/blocks': [],
};

let currentRoutes: Routes = defaults;
export const apiCalls: string[] = [];

export function fakeApi(overrides: Routes): Api {
    const routes = { ...defaults, ...overrides };
    currentRoutes = routes;
    const api = createApi(platform, createTokenStore(platform));
    apiCalls.length = 0;
    const resolve = async (method: string, path: string, body?: unknown) => {
        const key = `${method} ${path}`;
        apiCalls.push(key);
        if (!(key in routes)) throw new Error(`unexpected ${key}`);
        const value = routes[key];
        const result =
            typeof value === 'function' ? (value as (body?: unknown) => unknown)(body) : value;
        if (result instanceof ApiError) throw result;
        return result;
    };
    return {
        ...api,
        get: ((path: string) => resolve('GET', path)) as Api['get'],
        post: ((path: string, body?: unknown) => resolve('POST', path, body)) as Api['post'],
        patch: ((path: string, body?: unknown) => resolve('PATCH', path, body)) as Api['patch'],
        put: ((path: string, body?: unknown) => resolve('PUT', path, body)) as Api['put'],
        delete: ((path: string) => resolve('DELETE', path)) as Api['delete'],
    };
}

export const everyoneRole: Role = {
    id: 'everyone',
    name: '@everyone',
    color: null,
    position: 0,
    permissions: DEFAULT_EVERYONE,
    everyone: true,
    hoist: false,
};

export function serverDetail(
    server: Server,
    channels: Channel[],
    {
        roles = [everyoneRole],
        permissions = DEFAULT_EVERYONE,
        channelPermissions = {},
    }: {
        roles?: Role[];
        permissions?: number;
        channelPermissions?: Record<string, number>;
    } = {},
): ServerDetail {
    return {
        server,
        roles,
        channels,
        permissions: {
            server: permissions,
            channels: Object.fromEntries(
                channels.map((c) => [c.id, channelPermissions[c.id] ?? permissions]),
            ),
        },
    };
}

export const unauthorized = () => new ApiError(401, 'UNAUTHORIZED', 'Sign in required');

export type AckHandler = (payload: never) => unknown;

function routeValue<T>(key: string): T | undefined {
    if (!(key in currentRoutes)) return undefined;
    const value = currentRoutes[key];
    const result = typeof value === 'function' ? (value as () => unknown)() : value;
    return result instanceof ApiError ? undefined : (result as T);
}

// Built from the fake REST routes so tests describe their data once.
export function readyFromRoutes(): Ready {
    const servers = routeValue<Server[]>('GET /api/servers') ?? [];
    const details = servers.flatMap((x) => {
        const detail = routeValue<ServerDetail>(`GET /api/servers/${x.id}`);
        return detail ? [detail] : [];
    });
    return {
        serverVersion: 'test',
        protocol: PROTOCOL,
        minProtocol: PROTOCOL,
        servers: details,
        dms: routeValue<Dm[]>('GET /api/dms') ?? [],
        reads: details.flatMap(
            (d) => routeValue<ChannelRead[]>(`GET /api/servers/${d.server.id}/reads`) ?? [],
        ),
        friends: routeValue<Friend[]>('GET /api/friends') ?? [],
        presence: [],
        voice: [],
    };
}

export class FakeSocket {
    handlers = new Map<string, Array<(payload: unknown) => void>>();
    emitted: Array<[string, unknown]> = [];
    acks: Record<string, AckHandler> = {};
    connected = true;
    static autoReady = true;
    private readyScheduled = false;
    on(event: string, handler: (payload: unknown) => void) {
        this.handlers.set(event, [...(this.handlers.get(event) ?? []), handler]);
        if (event === 'ready' && FakeSocket.autoReady && !this.readyScheduled) {
            this.readyScheduled = true;
            setTimeout(() => this.fire('ready', readyFromRoutes()));
        }
        return this;
    }
    off(event: string, handler: (payload: unknown) => void) {
        this.handlers.set(
            event,
            (this.handlers.get(event) ?? []).filter((h) => h !== handler),
        );
        return this;
    }
    once(event: string, handler: (payload: unknown) => void) {
        const wrapped = (payload: unknown) => {
            this.off(event, wrapped);
            handler(payload);
        };
        return this.on(event, wrapped);
    }
    connect() {}
    disconnect() {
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
    // Server events change state outside any test interaction, so React has to be told.
    fire(event: string, payload?: unknown) {
        act(() => {
            for (const handler of this.handlers.get(event) ?? []) handler(payload);
        });
    }
}

export const fakeAuth = (overrides: object = {}) => overrides as unknown as PetalAuth;

export const sockets: FakeSocket[] = [];

export async function mockSocketModule() {
    return {
        ...(await vi.importActual<typeof import('#app/lib/socket')>('#app/lib/socket')),
        createSocket: vi.fn(() => {
            const socket = new FakeSocket();
            sockets.push(socket);
            return socket;
        }),
    };
}
