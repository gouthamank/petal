import { createStore } from './store';

export const viewer = createStore<{ scope: string; attachmentId: string } | null>(null);

export const viewerScope = (m: { channelId: string; threadId: string | null }) =>
    m.threadId ? `thread:${m.threadId}` : m.channelId;
