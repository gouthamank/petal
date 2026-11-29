import type { Presence, PresenceStatus } from '@petal/protocol';
import { createStore } from './store';

export const presence = createStore<Record<string, Presence>>({});

export function setPresence(entry: Presence) {
    presence.set({ ...presence.get(), [entry.userId]: entry });
}

export function replacePresence(entries: Presence[]) {
    presence.set(Object.fromEntries(entries.map((p) => [p.userId, p])));
}

const offline = (userId: string): Presence => ({ userId, status: 'offline', text: null });

export const presenceOf = (all: Record<string, Presence>, userId: string) =>
    all[userId] ?? offline(userId);

export function usePresence(userId: string): Presence {
    return presenceOf(presence.use(), userId);
}

export const presenceTone: Record<PresenceStatus, string> = {
    online: 'text-ok',
    idle: 'text-warn',
    dnd: 'text-err',
    offline: 'text-dim',
};
