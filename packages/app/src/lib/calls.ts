import { createStore } from './store';

export interface IncomingCall {
    channelId: string;
    userId: string;
    name: string;
    at: number;
}

export const RING_TIMEOUT_MS = 30_000;

export const incomingCalls = createStore<IncomingCall[]>([]);

export function ring(call: Omit<IncomingCall, 'at'>) {
    incomingCalls.set([
        ...incomingCalls.get().filter((c) => c.channelId !== call.channelId),
        { ...call, at: Date.now() },
    ]);
}

export function stopRinging(channelId: string) {
    if (incomingCalls.get().some((c) => c.channelId === channelId))
        incomingCalls.set(incomingCalls.get().filter((c) => c.channelId !== channelId));
}
