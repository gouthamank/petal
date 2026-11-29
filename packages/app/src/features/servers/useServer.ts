import { useSuspenseQuery } from '@tanstack/react-query';
import { useParams } from '@tanstack/react-router';
import { serverQuery } from '../../lib/queries';
import { useServices } from '../../lib/services';

export function useServer() {
    const { api } = useServices();
    const { serverId } = useParams({ from: '/app/servers/$serverId' });
    return useSuspenseQuery(serverQuery(api, serverId)).data;
}
