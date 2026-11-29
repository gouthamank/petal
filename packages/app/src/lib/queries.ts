import { queryOptions } from '@tanstack/react-query';
import type { Me, PublicConfig } from '@petal/protocol';
import { ApiError, type Api } from './api';

export const meQuery = (api: Api) =>
    queryOptions({
        queryKey: ['me'],
        queryFn: () =>
            api.get<Me>('/api/me').catch((err: unknown) => {
                if (err instanceof ApiError && err.status === 401) return null;
                throw err;
            }),
        staleTime: 60_000,
    });

export const configQuery = (api: Api) =>
    queryOptions({
        queryKey: ['config'],
        queryFn: () => api.get<PublicConfig>('/api/config'),
        staleTime: Infinity,
    });
