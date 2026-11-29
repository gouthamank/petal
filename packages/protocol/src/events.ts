import { z } from 'zod';
import type { Ack } from './ack';
import {
    editMessageInput,
    messageSchema,
    reactionInput,
    reactionSchema,
    sendMessageInput,
} from './messages';
import { channelSchema, memberSchema, serverSchema, serverSummarySchema } from './servers';

interface ClientEventDef {
    input: z.ZodType;
    ack: z.ZodType;
}

export const clientEvents = {
    ping: {
        input: z.object({ sentAt: z.number() }),
        ack: z.object({ sentAt: z.number(), serverAt: z.number() }),
    },
    'message:send': { input: sendMessageInput, ack: messageSchema },
    'message:edit': { input: editMessageInput, ack: messageSchema },
    'message:delete': { input: z.object({ messageId: z.string() }), ack: z.object({}) },
    'reaction:toggle': { input: reactionInput, ack: z.array(reactionSchema) },
    typing: { input: z.object({ channelId: z.string() }), ack: z.object({}) },
    'channel:read': {
        input: z.object({ channelId: z.string(), messageId: z.string() }),
        ack: z.object({}),
    },
    nudge: { input: z.object({ channelId: z.string() }), ack: z.object({}) },
} satisfies Record<string, ClientEventDef>;

export const serverEvents = {
    hello: z.object({ serverVersion: z.string() }),
    'server:joined': serverSummarySchema,
    'server:updated': serverSchema,
    'server:removed': z.object({
        serverId: z.string(),
        reason: z.enum(['left', 'kicked', 'deleted']),
    }),
    'channel:upserted': channelSchema,
    'channel:deleted': z.object({ serverId: z.string(), channelId: z.string() }),
    'channels:reordered': z.object({ serverId: z.string(), channels: z.array(channelSchema) }),
    'member:upserted': z.object({ serverId: z.string(), member: memberSchema }),
    'member:removed': z.object({ serverId: z.string(), userId: z.string() }),
    'message:created': messageSchema,
    'message:updated': messageSchema,
    'message:deleted': z.object({ channelId: z.string(), messageId: z.string() }),
    'reaction:updated': z.object({
        channelId: z.string(),
        messageId: z.string(),
        reactions: z.array(reactionSchema),
    }),
    typing: z.object({ channelId: z.string(), userId: z.string(), name: z.string() }),
    nudge: z.object({ channelId: z.string(), userId: z.string(), name: z.string() }),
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
