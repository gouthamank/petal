import { useEffect, useState } from 'react';
import { createStore } from '#app/lib/store';
import { watchSpeaking } from '#app/voice/levels';

export type TileId = `cam:${string}` | `screen:${string}`;

export const tileId = (kind: 'cam' | 'screen', userId: string): TileId => `${kind}:${userId}`;

export const pinnedTile = createStore<TileId | null>(null);
export const fullscreenTile = createStore<TileId | null>(null);
// The tile the stage is showing biggest, so a menu outside the stage can take it full screen.
export const featuredTile = createStore<TileId | null>(null);
export const previewOwnShare = createStore(false);

export function togglePin(id: TileId) {
    pinnedTile.set(pinnedTile.get() === id ? null : id);
}

// Re-renders only when the most recent speaker changes, never per audio frame.
export function useLastSpeaker(userIds: string[], meId: string): string | null {
    const [last, setLast] = useState<string | null>(null);
    const key = userIds.join(',');
    useEffect(() => {
        const offs = key
            .split(',')
            .filter(Boolean)
            .map((userId) =>
                watchSpeaking(userId, (speaking) => speaking && setLast(userId), userId === meId),
            );
        return () => offs.forEach((off) => off());
    }, [key, meId]);
    return last && userIds.includes(last) ? last : null;
}
