import { createStore } from './store';

export const viewer = createStore<{ channelId: string; attachmentId: string } | null>(null);
