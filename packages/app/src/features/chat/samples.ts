import type { ChatMessage } from '#app/lib/messages';
import { DM_PERMISSIONS } from '#app/lib/permissions';
import type { LineActions } from './MessageLine';

export const ME = 'preview-you';
const names: Record<string, string> = { june: 'Junebug', [ME]: 'you' };

export const sample = (
    id: string,
    authorId: string,
    content: string,
    minute: number,
    extra: Partial<ChatMessage> = {},
): ChatMessage => ({
    id,
    channelId: 'preview',
    threadId: null,
    thread: null,
    authorId,
    authorName: names[authorId] ?? authorId,
    authorImage: null,
    content,
    replyTo: null,
    mentions: [],
    attachments: [],
    reactions: [],
    editedAt: null,
    deletedAt: null,
    createdAt: new Date(Date.UTC(2026, 0, 1, 9, minute)).toISOString(),
    ...extra,
});

const noop = () => {};
export const sampleActions: LineActions = {
    reply: noop,
    edit: noop,
    remove: noop,
    react: noop,
    retry: noop,
    discard: noop,
    open: (url) => url,
};
export const sampleLineProps = {
    meId: ME,
    permissions: DM_PERMISSIONS,
    displayName: (id: string | null, fallback: string) => (id && names[id]) || fallback,
    showPreviews: false,
    actions: sampleActions,
};
