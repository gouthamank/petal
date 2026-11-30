import type { QueryClient } from '@tanstack/react-query';
import type { ChannelRead, Ready } from '@petal/protocol';
import { setParticipants, participants } from '#app/voice/store';
import { dmKeys } from './dms';
import { friendKeys } from './friends';
import { replacePresence } from './presence';
import { keys } from './queries';
import { readsKey } from './reads';

let latest: Ready | null = null;
let resolveFirst: (ready: Ready) => void = () => {};
let first = new Promise<Ready>((resolve) => (resolveFirst = resolve));

export function resetSnapshot() {
    latest = null;
    first = new Promise<Ready>((resolve) => (resolveFirst = resolve));
}

// Before the first `ready`, snapshot-backed queries wait for it instead of fetching; after it, they fetch.
export function fromSnapshot<T>(pick: (ready: Ready) => T | undefined, fetch: () => Promise<T>) {
    return async (): Promise<T> => {
        if (!latest) {
            const value = pick(await first);
            if (value !== undefined) return value;
        }
        return fetch();
    };
}

export const readsIn = (ready: Ready, serverId: string): ChannelRead[] | undefined => {
    const detail = ready.servers.find((d) => d.server.id === serverId);
    if (!detail) return undefined;
    const ids = new Set(detail.channels.map((c) => c.id));
    return ready.reads.filter((r) => ids.has(r.channelId));
};

const snapshotRoots = new Set(['servers', 'server', 'reads', 'dms', 'friends']);
export const isSnapshotKey = (key: readonly unknown[]) => snapshotRoots.has(key[0] as string);

export function applyReady(qc: QueryClient, ready: Ready) {
    const ids = new Set(ready.servers.map((d) => d.server.id));
    qc.setQueryData(
        keys.servers,
        ready.servers.map((d) => d.server),
    );
    for (const detail of ready.servers) {
        qc.setQueryData(keys.server(detail.server.id), detail);
        qc.setQueryData(readsKey(detail.server.id), readsIn(ready, detail.server.id));
    }
    for (const query of qc.getQueryCache().findAll({ queryKey: ['server'] })) {
        if (!ids.has(query.queryKey[1] as string)) qc.removeQueries({ queryKey: query.queryKey });
    }
    qc.setQueryData(dmKeys.list, ready.dms);
    qc.setQueryData(friendKeys.list, ready.friends);
    replacePresence(ready.presence);
    participants.set({});
    for (const { channelId, participants: list } of ready.voice) setParticipants(channelId, list);
    latest = ready;
    resolveFirst(ready);
}
