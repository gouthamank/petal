import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useRouter } from '@tanstack/react-router';
import type { Member, ServerDetail, ServerSummary } from '@petal/protocol';
import { sortChannels, upsertBy } from './channels';
import { keys } from './queries';
import { useServices } from './services';
import { createSocket, type PetalSocket } from './socket';
import { flash } from './status';

export type ConnectionState = 'connecting' | 'online' | 'offline';

interface RealtimeValue {
    socket: PetalSocket | null;
    state: ConnectionState;
}

const RealtimeContext = createContext<RealtimeValue>({ socket: null, state: 'connecting' });

const removalText = {
    left: 'you left',
    kicked: 'you were removed from',
    deleted: 'server deleted:',
};

export function RealtimeProvider({ meId, children }: { meId: string; children: ReactNode }) {
    const { platform, tokens, queryClient: qc } = useServices();
    const router = useRouter();
    const [value, setValue] = useState<RealtimeValue>({ socket: null, state: 'connecting' });

    useEffect(() => {
        const socket = createSocket(platform.serverUrl, tokens.get());
        let connectedOnce = false;
        setValue({ socket, state: 'connecting' });

        const setState = (state: ConnectionState) => setValue({ socket, state });
        const updateDetail = (serverId: string, fn: (d: ServerDetail) => ServerDetail) =>
            qc.setQueryData<ServerDetail>(keys.server(serverId), (d) => (d ? fn(d) : d));
        const updateList = (fn: (list: ServerSummary[]) => ServerSummary[]) =>
            qc.setQueryData<ServerSummary[]>(keys.servers, (list) => (list ? fn(list) : list));
        const params = () =>
            router.state.matches.at(-1)?.params as { serverId?: string; channelId?: string };

        socket.on('hello', () => {
            if (connectedOnce) void qc.invalidateQueries();
            connectedOnce = true;
            setState('online');
        });
        socket.on('disconnect', () => setState('offline'));
        socket.on('connect_error', () => setState('offline'));

        socket.on('server:joined', (summary) =>
            updateList((list) => upsertBy(list, summary, (s) => s.id)),
        );

        socket.on('server:updated', (server) => {
            updateList((list) => list.map((s) => (s.id === server.id ? { ...s, ...server } : s)));
            updateDetail(server.id, (d) => ({ ...d, server }));
        });

        socket.on('server:removed', ({ serverId, reason }) => {
            const name = qc
                .getQueryData<ServerSummary[]>(keys.servers)
                ?.find((s) => s.id === serverId)?.name;
            updateList((list) => list.filter((s) => s.id !== serverId));
            qc.removeQueries({ queryKey: keys.server(serverId) });
            qc.removeQueries({ queryKey: keys.members(serverId) });
            if (params().serverId === serverId) {
                void router.navigate({ to: '/' });
                if (reason !== 'left' && name) flash(`${removalText[reason]} ${name}`, 'error');
            }
        });

        socket.on('channel:upserted', (channel) =>
            updateDetail(channel.serverId, (d) => ({
                ...d,
                channels: sortChannels(upsertBy(d.channels, channel, (c) => c.id)),
            })),
        );

        socket.on('channel:deleted', ({ serverId, channelId }) => {
            updateDetail(serverId, (d) => ({
                ...d,
                channels: d.channels.filter((c) => c.id !== channelId),
            }));
            if (params().channelId === channelId) {
                void router.navigate({ to: '/servers/$serverId', params: { serverId } });
            }
        });

        socket.on('channels:reordered', ({ serverId, channels }) =>
            updateDetail(serverId, (d) => ({ ...d, channels: sortChannels(channels) })),
        );

        socket.on('member:upserted', ({ serverId, member }) => {
            qc.setQueryData<Member[]>(keys.members(serverId), (list) =>
                list ? upsertBy(list, member, (m) => m.userId) : list,
            );
            if (member.userId === meId) {
                updateDetail(serverId, (d) => ({ ...d, role: member.role }));
                updateList((list) =>
                    list.map((s) => (s.id === serverId ? { ...s, role: member.role } : s)),
                );
            }
        });

        socket.on('member:removed', ({ serverId, userId }) =>
            qc.setQueryData<Member[]>(keys.members(serverId), (list) =>
                list?.filter((m) => m.userId !== userId),
            ),
        );

        return () => {
            socket.close();
        };
    }, [platform.serverUrl, tokens, qc, router, meId]);

    return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}

export const useRealtime = () => useContext(RealtimeContext);
