import { io, type Socket } from 'socket.io-client';
import {
    PROTOCOL,
    type Ack,
    type ClientEventAck,
    type ClientEventInput,
    type ClientEventName,
    type ClientToServerEvents,
    type ServerToClientEvents,
} from '@petal/protocol';
import { strings } from '@petal/strings';

export type PetalSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const ACK_TIMEOUT_MS = 10_000;

export function createSocket(serverUrl: string, token: string | null): PetalSocket {
    return io(serverUrl || undefined, {
        transports: ['websocket'],
        withCredentials: true,
        auth: token ? { token, protocol: PROTOCOL } : { protocol: PROTOCOL },
    });
}

// Fails fast offline instead of letting Socket.io buffer the event and replay it much later.
export async function emitAck<E extends ClientEventName>(
    socket: PetalSocket,
    event: E,
    input: ClientEventInput<E>,
): Promise<Ack<ClientEventAck<E>>> {
    const fail = (message: string): Ack<never> => ({
        ok: false,
        error: { code: 'INTERNAL', message },
    });
    if (!isUp(socket)) return fail(strings.shell.offline.action);
    const timed = socket.timeout(ACK_TIMEOUT_MS);
    const emit = timed.emitWithAck.bind(timed) as unknown as (
        e: E,
        i: ClientEventInput<E>,
    ) => Promise<Ack<ClientEventAck<E>>>;
    try {
        return friendly(await emit(event, input));
    } catch {
        return fail(strings.shell.offline.timeout);
    }
}

// The server's limit message is terse; people see the app's own wording.
export function friendly<T>(res: Ack<T>): Ack<T> {
    return !res.ok && res.error.code === 'RATE_LIMITED'
        ? { ok: false, error: { ...res.error, message: strings.shell.rateLimited } }
        : res;
}

// The socket can look connected for a few seconds after the network drops, until the heartbeat notices.
const isUp = (socket: PetalSocket) => socket.connected && navigator.onLine !== false;

export function whenConnected(socket: PetalSocket): Promise<void> {
    if (isUp(socket)) return Promise.resolve();
    return new Promise((resolve) => {
        const check = () => {
            if (!isUp(socket)) return;
            socket.off('connect', check);
            window.removeEventListener('online', check);
            resolve();
        };
        socket.on('connect', check);
        window.addEventListener('online', check);
    });
}

// crypto.randomUUID needs a secure context, which a plain-http LAN address is not.
export function randomKey(): string {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
