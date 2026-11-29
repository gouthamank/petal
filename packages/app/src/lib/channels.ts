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

export function moveChannel(
    channels: Channel[],
    activeId: string,
    overId: string,
): Channel[] | null {
    const active = channels.find((c) => c.id === activeId);
    const over = channels.find((c) => c.id === overId);
    if (!active || !over || active.type !== over.type || active.id === over.id) return null;
    const group = sortChannels(channels).filter((c) => c.type === active.type);
    const from = group.indexOf(active);
    const to = group.indexOf(over);
    const moved = [...group];
    moved.splice(to, 0, ...moved.splice(from, 1));
    const positions = new Map(moved.map((c, i) => [c.id, i]));
    return sortChannels(
        channels.map((c) => (positions.has(c.id) ? { ...c, position: positions.get(c.id)! } : c)),
    );
}
