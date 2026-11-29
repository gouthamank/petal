import { z } from 'zod';
import type { Ack } from './ack';

interface ClientEventDef {
    input: z.ZodType;
    ack: z.ZodType;
}

export const clientEvents = {
    ping: {
        input: z.object({ sentAt: z.number() }),
        ack: z.object({ sentAt: z.number(), serverAt: z.number() }),
    },
} satisfies Record<string, ClientEventDef>;

export const serverEvents = {
    hello: z.object({ serverVersion: z.string() }),
} satisfies Record<string, z.ZodType>;

export type ClientEventName = keyof typeof clientEvents;
export type ServerEventName = keyof typeof serverEvents;

export type ClientEventInput<E extends ClientEventName> = z.input<
    (typeof clientEvents)[E]['input']
>;
export type ClientEventAck<E extends ClientEventName> = z.output<(typeof clientEvents)[E]['ack']>;
export type ServerEventPayload<E extends ServerEventName> = z.output<(typeof serverEvents)[E]>;

export type ClientToServerEvents = {
    [E in ClientEventName]: (
        data: ClientEventInput<E>,
        ack: (res: Ack<ClientEventAck<E>>) => void,
    ) => void;
};

export type ServerToClientEvents = {
    [E in ServerEventName]: (data: ServerEventPayload<E>) => void;
};
