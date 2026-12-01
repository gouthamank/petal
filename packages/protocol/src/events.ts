import { z } from 'zod';
import type { Ack } from './ack';
import {
    channelReadSchema,
    editMessageInput,
    messageSchema,
    reactionInput,
    reactionSchema,
    sendMessageInput,
} from './messages';
import {
    channelSchema,
    memberSchema,
    serverDetailSchema,
    serverSchema,
    serverSummarySchema,
} from './servers';
import {
    dmSchema,
    friendSchema,
    presenceSchema,
    selectableStatuses,
    setPresenceInput,
} from './social';
import {
    consumerOptionsSchema,
    joinVoiceAck,
    mediaSources,
    moderationActions,
    participantSchema,
    remoteProducerSchema,
    transportOptionsSchema,
    transportStatsSchema,
} from './voice';

export const voiceStateSchema = z.object({
    channelId: z.string(),
    participants: z.array(participantSchema),
});

// Sent once the socket has joined its rooms, so nothing between snapshot and live events is lost.
export const readySchema = z.object({
    serverVersion: z.string(),
    protocol: z.number().int(),
    minProtocol: z.number().int(),
    servers: z.array(serverDetailSchema),
    dms: z.array(dmSchema),
    reads: z.array(channelReadSchema),
    friends: z.array(friendSchema),
    presence: z.array(presenceSchema),
    voice: z.array(voiceStateSchema),
});
export type Ready = z.infer<typeof readySchema>;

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
    'voice:join': { input: z.object({ channelId: z.string() }), ack: joinVoiceAck },
    'voice:leave': { input: z.object({}), ack: z.object({}) },
    'voice:transport:create': {
        input: z.object({ direction: z.enum(['send', 'recv']) }),
        ack: transportOptionsSchema,
    },
    // Takes the call over on a new socket while the server still holds the peer.
    'voice:resume': {
        input: z.object({ channelId: z.string() }),
        ack: z.object({
            producers: z.array(remoteProducerSchema),
            ownProducerIds: z.array(z.string()),
        }),
    },
    'voice:transport:restartIce': {
        input: z.object({ transportId: z.string() }),
        ack: z.object({ iceParameters: z.record(z.string(), z.unknown()) }),
    },
    'voice:transport:connect': {
        input: z.object({
            transportId: z.string(),
            dtlsParameters: z.record(z.string(), z.unknown()),
        }),
        ack: z.object({}),
    },
    'voice:produce': {
        input: z.object({
            transportId: z.string(),
            kind: z.enum(['audio', 'video']),
            rtpParameters: z.record(z.string(), z.unknown()),
            source: z.enum(mediaSources),
        }),
        ack: z.object({ producerId: z.string() }),
    },
    'voice:producer:close': { input: z.object({ producerId: z.string() }), ack: z.object({}) },
    'voice:producer:pause': {
        input: z.object({ producerId: z.string(), paused: z.boolean() }),
        ack: z.object({}),
    },
    'voice:consume': {
        input: z.object({
            producerId: z.string(),
            rtpCapabilities: z.record(z.string(), z.unknown()),
        }),
        ack: consumerOptionsSchema,
    },
    'voice:consumer:resume': { input: z.object({ consumerId: z.string() }), ack: z.object({}) },
    'voice:consumer:layers': {
        input: z.object({ consumerId: z.string(), spatialLayer: z.number().int().min(0).max(2) }),
        ack: z.object({}),
    },
    'voice:state': {
        input: z.object({ muted: z.boolean(), deafened: z.boolean() }),
        ack: z.object({}),
    },
    'voice:stats': { input: z.object({}), ack: z.array(transportStatsSchema) },
    'voice:moderate': {
        input: z.object({
            channelId: z.string(),
            userId: z.string(),
            action: z.enum(moderationActions),
        }),
        ack: z.object({}),
    },
    'voice:move': {
        input: z.object({ userId: z.string(), channelId: z.string() }),
        ack: z.object({}),
    },
    'voice:disconnect': {
        input: z.object({ channelId: z.string(), userId: z.string() }),
        ack: z.object({}),
    },
    'presence:set': {
        input: setPresenceInput,
        ack: z.object({ status: z.enum(selectableStatuses), text: z.string().nullable() }),
    },
    'presence:idle': { input: z.object({ idle: z.boolean() }), ack: z.object({}) },
    'call:decline': { input: z.object({ channelId: z.string() }), ack: z.object({}) },
} satisfies Record<string, ClientEventDef>;

export const serverEvents = {
    ready: readySchema,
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
    // Roles, overrides or channels changed: refetch the server detail and members.
    'server:refresh': z.object({ serverId: z.string() }),
    'friend:upserted': friendSchema,
    'friend:removed': z.object({ userId: z.string() }),
    'message:created': messageSchema,
    'message:updated': messageSchema,
    'message:deleted': z.object({
        channelId: z.string(),
        threadId: z.string().nullable(),
        messageId: z.string(),
    }),
    'reaction:updated': z.object({
        channelId: z.string(),
        threadId: z.string().nullable(),
        messageId: z.string(),
        reactions: z.array(reactionSchema),
    }),
    typing: z.object({ channelId: z.string(), userId: z.string(), name: z.string() }),
    nudge: z.object({ channelId: z.string(), userId: z.string(), name: z.string() }),
    'voice:participants': voiceStateSchema,
    'voice:producer:new': remoteProducerSchema,
    'voice:producer:closed': z.object({ producerId: z.string() }),
    'voice:producer:paused': z.object({ producerId: z.string(), paused: z.boolean() }),
    'voice:consumer:closed': z.object({ consumerId: z.string() }),
    'voice:speakers': z.object({
        channelId: z.string(),
        speakers: z.array(z.object({ userId: z.string(), volume: z.number() })),
    }),
    'voice:ended': z.object({
        reason: z.enum(['moved', 'removed', 'channel-deleted', 'disconnected']),
    }),
    'voice:moved': z.object({ channelId: z.string(), serverId: z.string() }),
    presence: presenceSchema,
    'dm:upserted': dmSchema,
    'dm:removed': z.object({ channelId: z.string() }),
    'call:ring': z.object({ channelId: z.string(), userId: z.string(), name: z.string() }),
    'call:declined': z.object({ channelId: z.string(), userId: z.string() }),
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
