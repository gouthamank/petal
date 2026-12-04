import type { Platform } from '#app/platform/types';
import type { TokenStore } from './tokens';
import { PROTOCOL, PROTOCOL_HEADER, type AckError, type ApiErrorBody } from '@petal/protocol';
import { strings } from '@petal/strings';
import { requireUpgrade } from './upgrade';

export class ApiError extends Error {
    constructor(
        readonly status: number,
        readonly code: AckError['code'] | 'NETWORK',
        message: string,
    ) {
        super(message);
    }
}

export function createApi(platform: Platform, tokens: TokenStore) {
    const url = (path: string) => `${platform.serverUrl}${path}`;
    const unauthorized = new Set<() => void>();

    async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
        const headers = new Headers();
        const token = tokens.get();
        if (token) headers.set('authorization', `Bearer ${token}`);
        headers.set(PROTOCOL_HEADER, String(PROTOCOL));
        let payload: BodyInit | undefined;
        if (body instanceof FormData) payload = body;
        else if (body !== undefined) {
            headers.set('content-type', 'application/json');
            payload = JSON.stringify(body);
        }
        const res = await fetch(url(path), {
            method,
            headers,
            body: payload,
            credentials: platform.auth.mode === 'cookie' ? 'include' : 'omit',
        }).catch((err: unknown) => {
            throw new ApiError(0, 'NETWORK', err instanceof Error ? err.message : String(err));
        });
        // /api/me answers 401 for signed-out visitors, which is not an expiry.
        if (res.status === 401 && path !== '/api/me') unauthorized.forEach((fn) => fn());
        if (res.status === 426) requireUpgrade();
        if (!res.ok) {
            const data = (await res.json().catch(() => null)) as ApiErrorBody | null;
            const code = data?.error.code ?? 'INTERNAL';
            throw new ApiError(
                res.status,
                code,
                code === 'RATE_LIMITED'
                    ? strings.shell.rateLimited
                    : (data?.error.message ?? res.statusText),
            );
        }
        if (res.status === 204) return undefined as T;
        return (await res.json()) as T;
    }

    return {
        get: <T>(path: string) => request<T>('GET', path),
        post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
        patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, body),
        put: <T>(path: string, body?: unknown) => request<T>('PUT', path, body),
        delete: <T = void>(path: string) => request<T>('DELETE', path),
        onUnauthorized(listener: () => void) {
            unauthorized.add(listener);
            return () => void unauthorized.delete(listener);
        },
        assetUrl: (src: string | null) => (src?.startsWith('/') ? url(src) : src),
    };
}

export type Api = ReturnType<typeof createApi>;
