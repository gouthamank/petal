import { createStore } from './store';

export interface SystemLine {
    id: string;
    channelId: string;
    text: string;
    createdAt: string;
}

export const systemLines = createStore<SystemLine[]>([]);
export const nudges = createStore<{ channelId: string; at: number } | null>(null);

let seq = 0;

export function addSystemLine(channelId: string, text: string) {
    const line = { id: `sys-${seq++}`, channelId, text, createdAt: new Date().toISOString() };
    systemLines.set([...systemLines.get().slice(-50), line]);
}

export function noteNudge(channelId: string) {
    nudges.set({ channelId, at: Date.now() });
}
