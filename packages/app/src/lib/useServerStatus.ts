import { useEffect, useState } from 'react';
import { createSocket } from './socket';

export type ServerStatus =
    | { state: 'connecting' }
    | { state: 'online'; version: string; rttMs: number }
    | { state: 'offline' };

export function useServerStatus(serverUrl: string): ServerStatus {
    const [status, setStatus] = useState<ServerStatus>({ state: 'connecting' });

    useEffect(() => {
        const socket = createSocket(serverUrl);
        socket.on('hello', async ({ serverVersion }) => {
            const res = await socket.emitWithAck('ping', { sentAt: Date.now() });
            if (res.ok) {
                setStatus({
                    state: 'online',
                    version: serverVersion,
                    rttMs: Date.now() - res.data.sentAt,
                });
            }
        });
        socket.on('connect_error', () => setStatus({ state: 'offline' }));
        socket.on('disconnect', () => setStatus({ state: 'offline' }));
        return () => {
            socket.close();
        };
    }, [serverUrl]);

    return status;
}
