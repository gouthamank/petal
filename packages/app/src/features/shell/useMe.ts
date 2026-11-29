import { useSuspenseQuery } from '@tanstack/react-query';
import { meQuery } from '#app/lib/queries';
import { useServices } from '#app/lib/services';

export function useMe() {
    const { api } = useServices();
    const me = useSuspenseQuery(meQuery(api)).data;
    if (!me) throw new Error('useMe used outside an authenticated route');
    return me;
}
