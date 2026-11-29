import type { Server, Socket } from 'socket.io';
import {
    ackErr,
    ackOk,
    clientEvents,
    type ClientEventAck,
    type ClientEventName,
    type ClientToServerEvents,
    type ServerToClientEvents,
} from '@petal/protocol';
import type { z } from 'zod';
import { AppError } from '#server/errors';

export interface SocketData {
    user: { id: string; name: string };
}

export type AppServer = Server<ClientToServerEvents, ServerToClientEvents, object, SocketData>;
export type AppSocket = Socket<ClientToServerEvents, ServerToClientEvents, object, SocketData>;

type ParsedInput<E extends ClientEventName> = z.output<(typeof clientEvents)[E]['input']>;

export function handle<E extends ClientEventName>(
    socket: AppSocket,
    event: E,
    handler: (data: ParsedInput<E>) => Promise<ClientEventAck<E>> | ClientEventAck<E>,
): void {
    const schema = clientEvents[event].input;
    const listener = async (raw: unknown, ack: unknown) => {
        const reply = typeof ack === 'function' ? (ack as (res: unknown) => void) : () => {};
        const parsed = schema.safeParse(raw);
        if (!parsed.success) {
            reply(ackErr('BAD_REQUEST', parsed.error.issues.map((i) => i.message).join('; ')));
            return;
        }
        try {
            reply(ackOk(await handler(parsed.data as ParsedInput<E>)));
        } catch (err) {
            if (err instanceof AppError) {
                reply(ackErr(err.code, err.message));
            } else {
                console.error(`[socket] ${event} failed`, err);
                reply(ackErr('INTERNAL', 'Internal error'));
            }
        }
    };
    // Socket.io's listener type can't follow the generic E.
    socket.on(event, listener as never);
}
