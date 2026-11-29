import { createHmac } from 'node:crypto';
import type { IceServer } from '@petal/protocol';

// coturn's use-auth-secret scheme: username is "<expiry>:<user>", credential is base64 HMAC-SHA1 of it.
export function turnCredentials(
    config: { urls: string[]; secret?: string; ttl: number },
    userId: string,
    now = Date.now(),
): IceServer[] {
    if (!config.urls.length || !config.secret) return [];
    const username = `${Math.floor(now / 1000) + config.ttl}:${userId}`;
    const credential = createHmac('sha1', config.secret).update(username).digest('base64');
    return [{ urls: config.urls, username, credential }];
}
