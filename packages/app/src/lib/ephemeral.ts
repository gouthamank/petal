import { createStore } from './store';

export interface SystemLine {
    id: string;
    channelId: string;
    text: string;
    values?: Record<string, string>;
    createdAt: string;
}

export const systemLines = createStore<SystemLine[]>([]);
const nudgeListeners = new Set<(channelId: string) => void>();

let seq = 0;

export function addSystemLine(channelId: string, text: string, values?: Record<string, string>) {
    const line = {
        id: `sys-${seq++}`,
        channelId,
        text,
        values,
        createdAt: new Date().toISOString(),
    };
    systemLines.set([...systemLines.get().slice(-50), line]);
}

// A nudge is an event, not state: remounting a channel must not replay the last one.
export function noteNudge(channelId: string) {
    for (const listener of nudgeListeners) listener(channelId);
}

export function onNudge(listener: (channelId: string) => void): () => void {
    nudgeListeners.add(listener);
    return () => nudgeListeners.delete(listener);
}
