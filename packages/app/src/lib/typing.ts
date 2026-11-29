import { createStore } from './store';

const TTL = 5000;

type Typing = Record<string, Record<string, { name: string; until: number }>>;

export const typing = createStore<Typing>({});

export function noteTyping(channelId: string, userId: string, name: string) {
    const all = typing.get();
    typing.set({
        ...all,
        [channelId]: { ...all[channelId], [userId]: { name, until: Date.now() + TTL } },
    });
    setTimeout(prune, TTL + 50);
}

export function clearTyping(channelId: string, userId: string) {
    const all = typing.get();
    if (!all[channelId]?.[userId]) return;
    const rest = { ...all[channelId] };
    delete rest[userId];
    typing.set({ ...all, [channelId]: rest });
}

function prune() {
    const now = Date.now();
    const next: Typing = {};
    for (const [channelId, users] of Object.entries(typing.get())) {
        next[channelId] = Object.fromEntries(
            Object.entries(users).filter(([, u]) => u.until > now),
        );
    }
    typing.set(next);
}
