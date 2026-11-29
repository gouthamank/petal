import { useEffect, useState } from 'react';
import { createSocket } from '../../lib/socket';
import { useServices } from '../../lib/services';

export type ServerStatus =
    | { state: 'connecting' }
    | { state: 'online'; version: string; rttMs: number }
    | { state: 'offline' };

export function useServerStatus(): ServerStatus {
    const { platform, tokens } = useServices();
    const [status, setStatus] = useState<ServerStatus>({ state: 'connecting' });

    useEffect(() => {
        const socket = createSocket(platform.serverUrl, tokens.get());
        socket.on('hello', async ({ serverVersion }) => {
            const res = await socket.emitWithAck('ping', { sentAt: Date.now() });
            if (res.ok)
                setStatus({
                    state: 'online',
                    version: serverVersion,
                    rttMs: Date.now() - res.data.sentAt,
                });
        });
        socket.on('connect_error', () => setStatus({ state: 'offline' }));
        socket.on('disconnect', () => setStatus({ state: 'offline' }));
        return () => {
            socket.close();
        };
    }, [platform.serverUrl, tokens]);

    return status;
}
