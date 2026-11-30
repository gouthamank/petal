import { queryOptions } from '@tanstack/react-query';
import type {
    Invite,
    InvitePreview,
    Me,
    Member,
    Override,
    PublicConfig,
    ServerDetail,
    ServerSummary,
} from '@petal/protocol';
import { ApiError, type Api } from './api';
import { fromSnapshot } from './snapshot';

export const keys = {
    me: ['me'] as const,
    config: ['config'] as const,
    servers: ['servers'] as const,
    server: (id: string) => ['server', id] as const,
    members: (id: string) => ['members', id] as const,
    invites: (id: string) => ['invites', id] as const,
    overrides: (channelId: string) => ['overrides', channelId] as const,
    invite: (code: string) => ['invite', code] as const,
};

export const meQuery = (api: Api) =>
    queryOptions({
        queryKey: keys.me,
        queryFn: () =>
            api.get<Me>('/api/me').catch((err: unknown) => {
                if (err instanceof ApiError && err.status === 401) return null;
                throw err;
            }),
        staleTime: 60_000,
    });

export const configQuery = (api: Api) =>
    queryOptions({
        queryKey: keys.config,
        queryFn: () => api.get<PublicConfig>('/api/config'),
        staleTime: Infinity,
    });

export const serversQuery = (api: Api) =>
    queryOptions({
        queryKey: keys.servers,
        queryFn: fromSnapshot(
            (r) => r.servers.map((d) => d.server),
            () => api.get<ServerSummary[]>('/api/servers'),
        ),
        staleTime: Infinity,
    });

export const serverQuery = (api: Api, serverId: string) =>
    queryOptions({
        queryKey: keys.server(serverId),
        queryFn: fromSnapshot(
            (r) => r.servers.find((d) => d.server.id === serverId),
            () => api.get<ServerDetail>(`/api/servers/${serverId}`),
        ),
        staleTime: Infinity,
    });

export const membersQuery = (api: Api, serverId: string) =>
    queryOptions({
        queryKey: keys.members(serverId),
        queryFn: () => api.get<Member[]>(`/api/servers/${serverId}/members`),
        staleTime: Infinity,
    });

export const invitesQuery = (api: Api, serverId: string) =>
    queryOptions({
        queryKey: keys.invites(serverId),
        queryFn: () => api.get<Invite[]>(`/api/servers/${serverId}/invites`),
    });

export const invitePreviewQuery = (api: Api, code: string) =>
    queryOptions({
        queryKey: keys.invite(code),
        queryFn: () => api.get<InvitePreview>(`/api/invites/${code}`),
        retry: false,
    });

export const overridesQuery = (api: Api, channelId: string) =>
    queryOptions({
        queryKey: keys.overrides(channelId),
        queryFn: () => api.get<Override[]>(`/api/channels/${channelId}/overrides`),
    });
