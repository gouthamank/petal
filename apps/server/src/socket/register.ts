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
import type { Bucket, Limiter } from '#server/services/limits';
import { strings } from '@petal/strings';

export interface SocketLog {
    info(data: Record<string, unknown>, msg: string): void;
    error(data: Record<string, unknown>, msg: string): void;
}

export interface SocketData {
    user: { id: string; name: string };
    limits: Limiter;
    log?: SocketLog;
}

export type AppServer = Server<ClientToServerEvents, ServerToClientEvents, object, SocketData>;
export type AppSocket = Socket<ClientToServerEvents, ServerToClientEvents, object, SocketData>;

// Voice signalling (transports, produce, consume) stays unlimited: setting up a call bursts by design.
export const LIMITS: Partial<Record<ClientEventName, Bucket>> = {
    'message:send': 'send',
    'message:edit': 'edit',
    'message:delete': 'edit',
    'reaction:toggle': 'react',
    typing: 'typing',
    'voice:join': 'join',
};

type ParsedInput<E extends ClientEventName> = z.output<(typeof clientEvents)[E]['input']>;

export function handle<E extends ClientEventName>(
    socket: AppSocket,
    event: E,
    handler: (data: ParsedInput<E>) => Promise<ClientEventAck<E>> | ClientEventAck<E>,
): void {
    const schema = clientEvents[event].input;
    const listener = async (raw: unknown, ack: unknown) => {
        const reply = typeof ack === 'function' ? (ack as (res: unknown) => void) : () => {};
        const bucket = LIMITS[event];
        if (bucket && !socket.data.limits.take(socket.data.user.id, bucket)) {
            // Typing is fire-and-forget; a dropped one is not worth an error.
            reply(
                bucket === 'typing' ? ackOk({}) : ackErr('RATE_LIMITED', strings.errors.slowDown),
            );
            return;
        }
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
                const data = { err, event, userId: socket.data.user.id };
                if (socket.data.log) socket.data.log.error(data, 'socket handler failed');
                else console.error(`[socket] ${event} failed`, err);
                reply(ackErr('INTERNAL', strings.errors.internal));
            }
        }
    };
    // Socket.io's listener type can't follow the generic E.
    socket.on(event, listener as never);
}
