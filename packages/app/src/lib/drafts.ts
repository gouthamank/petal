// Session storage: drafts survive a reload or a channel switch but not quitting the app.
const PREFIX = 'petal.draft.';

const keyFor = (channelId: string, threadId: string | null) =>
    `${PREFIX}${channelId}${threadId ? `:${threadId}` : ''}`;

export function readDraft(channelId: string, threadId: string | null): string {
    try {
        return sessionStorage.getItem(keyFor(channelId, threadId)) ?? '';
    } catch {
        return '';
    }
}

export function saveDraft(channelId: string, threadId: string | null, text: string) {
    try {
        if (text) sessionStorage.setItem(keyFor(channelId, threadId), text);
        else sessionStorage.removeItem(keyFor(channelId, threadId));
    } catch {
        // Storage can be unavailable or full; the draft just won't survive.
    }
}
