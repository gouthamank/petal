import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useRouter } from '@tanstack/react-router';
import { PROTOCOL } from '@petal/protocol';
import { isIdle, watchIdle } from './idle';
import { newerAvailable, requireUpgrade } from './upgrade';
import { applyReady, isSnapshotKey } from './snapshot';
import { isTimelineKey, refreshTimelines } from './messages';
import { restoreCall, voiceDisconnected, voiceReconnected } from '#app/voice/controller';
import { useServices } from './services';
import { signOut } from './session';
import { createSocket, type PetalSocket } from './socket';
import { createEventContext } from './events/context';
import { registerCallEvents } from './events/calls';
import { registerMessageEvents } from './events/messages';
import { registerServerEvents } from './events/servers';

export type ConnectionState = 'connecting' | 'online' | 'offline';

interface RealtimeValue {
    socket: PetalSocket | null;
    state: ConnectionState;
}

const RealtimeContext = createContext<RealtimeValue>({ socket: null, state: 'connecting' });

export function RealtimeProvider({ meId, children }: { meId: string; children: ReactNode }) {
    const services = useServices();
    const { platform, tokens, api, queryClient: qc } = services;
    const router = useRouter();
    const [value, setValue] = useState<RealtimeValue>({ socket: null, state: 'connecting' });

    useEffect(() => {
        const socket = createSocket(platform.serverUrl, tokens.get());
        let connectedOnce = false;
        setValue({ socket, state: 'connecting' });

        const setState = (state: ConnectionState) => setValue({ socket, state });
        const ctx = createEventContext({ socket, qc, api, router, platform, meId });

        socket.on('ready', (ready) => {
            if (ready.minProtocol > PROTOCOL) {
                socket.disconnect();
                return requireUpgrade();
            }
            if (ready.protocol > PROTOCOL && !newerAvailable.get()) {
                newerAvailable.set(true);
                void platform.updates?.check();
            }
            applyReady(qc, ready);
            if (!connectedOnce) void restoreCall(socket);
            if (connectedOnce) {
                void qc.invalidateQueries({
                    predicate: (q) => !isSnapshotKey(q.queryKey) && !isTimelineKey(q.queryKey),
                });
                void refreshTimelines(api, qc);
                void voiceReconnected(socket);
            }
            connectedOnce = true;
            setState('online');
        });
        socket.on('disconnect', () => {
            setState('offline');
            voiceDisconnected();
        });
        registerCallEvents(ctx);

        let expired = false;
        const expire = () => {
            if (expired) return;
            expired = true;
            void signOut(services, router, 'expired');
        };
        const stopUnauthorized = api.onUnauthorized(expire);
        socket.on('connect_error', (err) => {
            if (err.message === 'UNAUTHORIZED') expire();
            else if (err.message === 'UPGRADE_REQUIRED') {
                socket.disconnect();
                requireUpgrade();
            } else setState('offline');
        });

        registerServerEvents(ctx);
        registerMessageEvents(ctx);

        const goneOffline = () => setState('offline');
        const backOnline = () => {
            if (socket.connected) setState('online');
            else socket.connect();
        };
        window.addEventListener('offline', goneOffline);
        window.addEventListener('online', backOnline);

        const stopIdle = watchIdle(platform, (idle) => {
            if (socket.connected) void socket.emitWithAck('presence:idle', { idle });
        });
        socket.on('ready', () => {
            if (isIdle()) void socket.emitWithAck('presence:idle', { idle: true });
        });

        return () => {
            window.removeEventListener('offline', goneOffline);
            window.removeEventListener('online', backOnline);
            stopUnauthorized();
            stopIdle();
            socket.close();
        };
    }, [services, platform, tokens, api, qc, router, meId]);

    return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}

export const useRealtime = () => useContext(RealtimeContext);
