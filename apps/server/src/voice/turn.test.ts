import { createHmac } from 'node:crypto';
import { expect, it } from 'vitest';
import { turnCredentials } from './turn';

it('signs time-limited coturn credentials and stays off without a secret', () => {
    const now = Date.UTC(2026, 0, 1);
    const [server] = turnCredentials(
        { urls: ['turn:turn.example.com:3478'], secret: 's3cret', ttl: 3600 },
        'u1',
        now,
    );
    const username = `${now / 1000 + 3600}:u1`;
    expect(server).toEqual({
        urls: ['turn:turn.example.com:3478'],
        username,
        credential: createHmac('sha1', 's3cret').update(username).digest('base64'),
    });
    expect(turnCredentials({ urls: ['turn:x'], ttl: 60 }, 'u1')).toEqual([]);
    expect(turnCredentials({ urls: [], secret: 's', ttl: 60 }, 'u1')).toEqual([]);
});
