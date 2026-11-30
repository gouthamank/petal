import { queryOptions, type QueryClient } from '@tanstack/react-query';
import { isAfter, type ChannelRead, type ServerDetail } from '@petal/protocol';
import type { Api } from './api';
import { patchDm } from './dms';
import { fromSnapshot, readsIn } from './snapshot';

export const readsKey = (serverId: string) => ['reads', serverId] as const;

export const readsQuery = (api: Api, serverId: string) =>
    queryOptions({
        queryKey: readsKey(serverId),
        queryFn: fromSnapshot(
            (r) => readsIn(r, serverId),
            () => api.get<ChannelRead[]>(`/api/servers/${serverId}/reads`),
        ),
        staleTime: Infinity,
    });

export function serverIdForChannel(qc: QueryClient, channelId: string): string | undefined {
    for (const [, detail] of qc.getQueriesData<ServerDetail>({ queryKey: ['server'] })) {
        if (detail?.channels.some((c) => c.id === channelId)) return detail.server.id;
    }
    return undefined;
}

function patch(qc: QueryClient, channelId: string, fn: (r: ChannelRead) => ChannelRead) {
    const serverId = serverIdForChannel(qc, channelId);
    if (!serverId) return;
    qc.setQueryData<ChannelRead[]>(readsKey(serverId), (list) => {
        if (!list) return list;
        const existing = list.find((r) => r.channelId === channelId) ?? {
            channelId,
            lastReadId: null,
            lastMessageId: null,
            mentionCount: 0,
        };
        return [...list.filter((r) => r.channelId !== channelId), fn(existing)];
    });
}

export function noteMessage(
    qc: QueryClient,
    channelId: string,
    messageId: string,
    mine: boolean,
    mentionsMe = false,
) {
    patch(qc, channelId, (r) => ({
        ...r,
        mentionCount: mine ? 0 : r.mentionCount + (mentionsMe ? 1 : 0),
        lastMessageId: isAfter(messageId, r.lastMessageId) ? messageId : r.lastMessageId,
        lastReadId: mine && isAfter(messageId, r.lastReadId) ? messageId : r.lastReadId,
    }));
}

export function noteRead(qc: QueryClient, channelId: string, messageId: string) {
    patchDm(qc, channelId, (dm) =>
        isAfter(messageId, dm.lastReadId) ? { ...dm, lastReadId: messageId } : dm,
    );
    patch(qc, channelId, (r) => ({
        ...r,
        lastReadId: isAfter(messageId, r.lastReadId) ? messageId : r.lastReadId,
        mentionCount: isAfter(r.lastMessageId, messageId) ? r.mentionCount : 0,
    }));
}

export const isUnread = (r: ChannelRead | undefined) =>
    !!r && isAfter(r.lastMessageId, r.lastReadId);
