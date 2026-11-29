import type { Channel } from '@petal/protocol';

export function sortChannels(channels: Channel[]): Channel[] {
    return [...channels].sort((a, b) =>
        a.type === b.type ? a.position - b.position : a.type === 'text' ? -1 : 1,
    );
}

export function upsertBy<T>(items: T[], item: T, key: (t: T) => string): T[] {
    const id = key(item);
    return items.some((i) => key(i) === id)
        ? items.map((i) => (key(i) === id ? item : i))
        : [...items, item];
}
