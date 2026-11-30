import { queryOptions, type QueryClient } from '@tanstack/react-query';
import { isAfter, type Dm, type Member, type Message, type UserSummary } from '@petal/protocol';
import type { Api } from './api';
import { fromSnapshot } from './snapshot';

export const dmKeys = {
    list: ['dms'] as const,
    contacts: ['contacts'] as const,
};

export const dmsQuery = (api: Api) =>
    queryOptions({
        queryKey: dmKeys.list,
        queryFn: fromSnapshot(
            (r) => r.dms,
            () => api.get<Dm[]>('/api/dms'),
        ),
        staleTime: Infinity,
    });

export const contactsQuery = (api: Api) =>
    queryOptions({
        queryKey: dmKeys.contacts,
        queryFn: () => api.get<UserSummary[]>('/api/contacts'),
        staleTime: 60_000,
    });

const sorted = (list: Dm[]) => [...list].sort((a, b) => b.activeAt.localeCompare(a.activeAt));

export const dmFor = (qc: QueryClient, channelId: string) =>
    qc.getQueryData<Dm[]>(dmKeys.list)?.find((d) => d.id === channelId);

export function upsertDm(qc: QueryClient, dm: Dm) {
    qc.setQueryData<Dm[]>(dmKeys.list, (list) =>
        list ? sorted([...list.filter((d) => d.id !== dm.id), dm]) : list,
    );
}

export function removeDm(qc: QueryClient, channelId: string) {
    qc.setQueryData<Dm[]>(dmKeys.list, (list) => list?.filter((d) => d.id !== channelId));
}

export function patchDm(qc: QueryClient, channelId: string, fn: (dm: Dm) => Dm): boolean {
    const dm = dmFor(qc, channelId);
    if (dm) upsertDm(qc, fn(dm));
    return !!dm;
}

export function noteDmMessage(qc: QueryClient, message: Message, mine: boolean): boolean {
    return patchDm(qc, message.channelId, (dm) =>
        isAfter(message.id, dm.lastMessageId)
            ? {
                  ...dm,
                  lastMessageId: message.id,
                  lastReadId: mine ? message.id : dm.lastReadId,
                  activeAt: message.createdAt,
                  preview: {
                      authorId: message.authorId,
                      content: message.content?.slice(0, 120) ?? null,
                      createdAt: message.createdAt,
                  },
              }
            : dm,
    );
}

export const isDmUnread = (dm: Dm) => isAfter(dm.lastMessageId, dm.lastReadId);

export const dmMembers = (dm: Dm): Member[] =>
    dm.participants.map((p) => ({
        ...p,
        roleIds: [],
        joinedAt: '',
    }));
