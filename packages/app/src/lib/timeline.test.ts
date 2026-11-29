import type { ChatMessage } from './messages';
import { buildTimeline, toRuns } from './timeline';

const msg = (
    id: string,
    authorId: string,
    createdAt: string,
    extra: Partial<ChatMessage> = {},
): ChatMessage => ({
    id,
    channelId: 'c',
    threadId: null,
    thread: null,
    authorId,
    authorName: authorId,
    authorImage: null,
    content: 'hi',
    replyTo: null,
    mentions: [],
    attachments: [],
    reactions: [],
    editedAt: null,
    deletedAt: null,
    createdAt,
    ...extra,
});

it('groups runs by author within five minutes and splits by day', () => {
    const items = buildTimeline([
        msg('01', 'a', '2026-11-28T22:00:00Z'),
        msg('02', 'a', '2026-11-28T22:02:00Z'),
        msg('03', 'a', '2026-11-28T22:09:00Z'),
        msg('04', 'b', '2026-11-28T22:09:30Z'),
        msg('05', 'b', '2026-11-30T09:00:00Z'),
    ]);
    expect(
        items.map((i) => (i.kind === 'message' ? `${i.message.id}${i.cont ? '+' : ''}` : i.kind)),
    ).toEqual(['day', '01', '02+', '03', '04', 'day', '05']);
});

it('marks the first unread message from someone else', () => {
    const items = buildTimeline(
        [
            msg('01', 'a', '2026-11-28T22:00:00Z'),
            msg('02', 'me', '2026-11-28T22:01:00Z'),
            msg('03', 'a', '2026-11-28T22:02:00Z'),
        ],
        [],
        '01',
        'me',
    );
    expect(items.map((i) => (i.kind === 'message' ? i.message.id : i.kind))).toEqual([
        'day',
        '01',
        '02',
        'new',
        '03',
    ]);
});

it('never groups replies, actions or messages after a system line', () => {
    const items = buildTimeline(
        [
            msg('01', 'a', '2026-11-28T22:00:00Z'),
            msg('02', 'a', '2026-11-28T22:00:10Z', {
                replyTo: { id: '01', authorId: 'a', authorName: 'a', content: 'hi' },
            }),
            msg('03', 'a', '2026-11-28T22:00:20Z', { content: '/me waves' }),
            msg('05', 'a', '2026-11-28T22:00:40Z'),
        ],
        [{ id: 's', channelId: 'c', text: 'nudge', createdAt: '2026-11-28T22:00:30Z' }],
    );
    expect(items.filter((i) => i.kind === 'message' && i.cont)).toHaveLength(0);
    expect(items.map((i) => i.kind)).toContain('system');
});

describe('toRuns', () => {
    it('groups by author within five minutes, keeping replies and /me inside', () => {
        const items = buildTimeline([
            msg('01', 'a', '2026-01-01T10:00:00Z'),
            msg('02', 'a', '2026-01-01T10:01:00Z', {
                replyTo: { id: '01', authorId: 'a', authorName: 'a', content: 'hi' },
            }),
            msg('03', 'a', '2026-01-01T10:02:00Z', { content: '/me waves' }),
            msg('04', 'b', '2026-01-01T10:03:00Z'),
            msg('05', 'b', '2026-01-01T10:20:00Z'),
        ]);
        const runs = toRuns(items).filter((b) => b.kind === 'run');
        expect(runs.map((r) => r.messages.map((m) => m.id))).toEqual([
            ['01', '02', '03'],
            ['04'],
            ['05'],
        ]);
    });
});
