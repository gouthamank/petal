import { useSuspenseQuery } from '@tanstack/react-query';
import { useParams } from '@tanstack/react-router';
import { serverQuery } from '#app/lib/queries';
import { useServerPermissions } from '#app/lib/permissions';
import { useServices } from '#app/lib/services';

export function useServerId(): string {
    const { serverId } = useParams({ strict: false });
    if (!serverId) throw new Error('useServer used outside a server route');
    return serverId;
}

export function useServer() {
    const { api } = useServices();
    return useSuspenseQuery(serverQuery(api, useServerId())).data;
}

export function usePermissions() {
    return useServerPermissions(useServerId());
}
