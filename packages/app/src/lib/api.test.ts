import { afterEach, expect, it, vi } from 'vitest';
import { PROTOCOL, PROTOCOL_HEADER } from '@petal/protocol';
import { createApi } from './api';
import { upgradeRequired } from './upgrade';
import { platform } from '#app/test/fakes';
import type { TokenStore } from './tokens';

const tokens = { get: () => null } as unknown as TokenStore;

afterEach(() => {
    vi.unstubAllGlobals();
    upgradeRequired.set(false);
});

it('sends its protocol and stops the app on 426', async () => {
    const fetch = vi.fn(
        async () =>
            new Response(JSON.stringify({ error: { code: 'UPGRADE_REQUIRED', message: 'old' } }), {
                status: 426,
            }),
    );
    vi.stubGlobal('fetch', fetch);
    const api = createApi(platform, tokens);
    await expect(api.get('/api/me')).rejects.toMatchObject({ code: 'UPGRADE_REQUIRED' });
    const headers = (fetch.mock.calls[0] as unknown as [string, RequestInit])[1].headers as Headers;
    expect(headers.get(PROTOCOL_HEADER)).toBe(String(PROTOCOL));
    expect(upgradeRequired.get()).toBe(true);
});
