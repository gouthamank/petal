import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { Friend, UserSummary } from '@petal/protocol';
import type { Api } from './api';
import { fromSnapshot } from './snapshot';
import { upsertBy } from './channels';
import { dmKeys } from './dms';

export const friendKeys = {
    list: ['friends'] as const,
    blocks: ['blocks'] as const,
};

export const friendsQuery = (api: Api) =>
    queryOptions({
        queryKey: friendKeys.list,
        queryFn: fromSnapshot(
            (r) => r.friends,
            () => api.get<Friend[]>('/api/friends'),
        ),
        staleTime: Infinity,
    });

export const blocksQuery = (api: Api) =>
    queryOptions({
        queryKey: friendKeys.blocks,
        queryFn: () => api.get<UserSummary[]>('/api/blocks'),
        staleTime: Infinity,
    });

export function upsertFriend(qc: QueryClient, friend: Friend) {
    qc.setQueryData<Friend[]>(friendKeys.list, (list) =>
        list ? upsertBy(list, friend, (f) => f.user.userId) : list,
    );
    void qc.invalidateQueries({ queryKey: dmKeys.contacts });
}

export function removeFriend(qc: QueryClient, userId: string) {
    qc.setQueryData<Friend[]>(friendKeys.list, (list) =>
        list?.filter((f) => f.user.userId !== userId),
    );
    void qc.invalidateQueries({ queryKey: dmKeys.contacts });
}

export function friendActions(api: Api, qc: QueryClient) {
    return {
        request: async (username: string) => {
            const friend = await api.post<Friend>('/api/friends', { username });
            upsertFriend(qc, friend);
            return friend;
        },
        accept: async (userId: string) => {
            upsertFriend(qc, await api.post<Friend>(`/api/friends/${userId}/accept`));
        },
        remove: async (userId: string) => {
            await api.delete(`/api/friends/${userId}`);
            removeFriend(qc, userId);
        },
        block: async (userId: string) => {
            await api.put(`/api/blocks/${userId}`);
            removeFriend(qc, userId);
            void qc.invalidateQueries({ queryKey: friendKeys.blocks });
        },
        unblock: async (userId: string) => {
            await api.delete(`/api/blocks/${userId}`);
            void qc.invalidateQueries({ queryKey: friendKeys.blocks });
            void qc.invalidateQueries({ queryKey: dmKeys.contacts });
        },
    };
}
