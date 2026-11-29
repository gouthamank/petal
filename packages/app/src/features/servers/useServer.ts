import { useSuspenseQuery } from '@tanstack/react-query';
import { useParams } from '@tanstack/react-router';
import { serverQuery } from '../../lib/queries';
import { useServices } from '../../lib/services';

export function useServerId(): string {
    const { serverId } = useParams({ strict: false });
    if (!serverId) throw new Error('useServer used outside a server route');
    return serverId;
}

export function useServer() {
    const { api } = useServices();
    return useSuspenseQuery(serverQuery(api, useServerId())).data;
}
