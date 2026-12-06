import { createAuthClient } from 'better-auth/react';
import { inferAdditionalFields, oneTimeTokenClient } from 'better-auth/client/plugins';
import { PROTOCOL, PROTOCOL_HEADER } from '@petal/protocol';
import type { Platform } from '#app/platform/types';
import type { TokenStore } from './tokens';

export function createPetalAuth(platform: Platform, tokens: TokenStore) {
    const bearer = platform.auth.mode === 'bearer';
    return createAuthClient({
        baseURL: `${platform.serverUrl || window.location.origin}/api/auth`,
        plugins: [
            oneTimeTokenClient(),
            inferAdditionalFields({ user: { username: { type: 'string', required: false } } }),
        ],
        fetchOptions: {
            credentials: bearer ? 'omit' : 'include',
            headers: { [PROTOCOL_HEADER]: String(PROTOCOL) },
            auth: bearer ? { type: 'Bearer', token: () => tokens.get() ?? undefined } : undefined,
            onSuccess: async ({ response }) => {
                const token = response.headers.get('set-auth-token');
                if (bearer && token) await tokens.set(token);
            },
        },
    });
}

export type PetalAuth = ReturnType<typeof createPetalAuth>;

// better-auth types its error codes on the client but serves them through a proxy, so they're checked by type.
export type AuthErrorCode = keyof PetalAuth['$ERROR_CODES'];
export const authCode = <C extends AuthErrorCode>(code: C): C => code;
