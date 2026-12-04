import { createContext, useContext, type ReactNode } from 'react';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useParams } from '@tanstack/react-router';
import { serverQuery } from '#app/lib/queries';
import { useServerPermissions } from '#app/lib/permissions';
import { useServices } from '#app/lib/services';

// Lets server menus and dialogs work away from the server's own page, such as from the root list.
const ServerIdContext = createContext<string | null>(null);

export function ServerScope({ serverId, children }: { serverId: string; children: ReactNode }) {
    return <ServerIdContext.Provider value={serverId}>{children}</ServerIdContext.Provider>;
}

function useServerId(): string {
    const scoped = useContext(ServerIdContext);
    const { serverId } = useParams({ strict: false });
    const id = scoped ?? serverId;
    if (!id) throw new Error('useServer used outside a server route');
    return id;
}

export function useServer() {
    const { api } = useServices();
    return useSuspenseQuery(serverQuery(api, useServerId())).data;
}

export function usePermissions() {
    return useServerPermissions(useServerId());
}
