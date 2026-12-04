import { z } from 'zod';

// mediasoup RTP/ICE/DTLS shapes are validated by mediasoup itself; the contract only checks their envelope.
const opaque = z.record(z.string(), z.unknown());

export const mediaSources = ['mic', 'camera', 'screen', 'screen-audio'] as const;
export type MediaSource = (typeof mediaSources)[number];

export const moderationActions = ['mute', 'unmute', 'deafen', 'undeafen'] as const;
export type ModerationAction = (typeof moderationActions)[number];

export const participantSchema = z.object({
    userId: z.string(),
    muted: z.boolean(),
    deafened: z.boolean(),
    serverMuted: z.boolean(),
    serverDeafened: z.boolean(),
    camera: z.boolean(),
    screen: z.boolean(),
});
export type Participant = z.infer<typeof participantSchema>;

export const remoteProducerSchema = z.object({
    producerId: z.string(),
    userId: z.string(),
    kind: z.enum(['audio', 'video']),
    source: z.enum(mediaSources),
    paused: z.boolean(),
});
export type RemoteProducer = z.infer<typeof remoteProducerSchema>;

export const transportOptionsSchema = z.object({
    id: z.string(),
    iceParameters: opaque,
    iceCandidates: z.array(opaque),
    dtlsParameters: opaque,
});
export type TransportOptionsDto = z.infer<typeof transportOptionsSchema>;

export const consumerOptionsSchema = z.object({
    id: z.string(),
    producerId: z.string(),
    kind: z.enum(['audio', 'video']),
    rtpParameters: opaque,
    producerPaused: z.boolean(),
    source: z.enum(mediaSources),
    userId: z.string(),
});
export type ConsumerOptionsDto = z.infer<typeof consumerOptionsSchema>;

export const iceServerSchema = z.object({
    urls: z.array(z.string()),
    username: z.string(),
    credential: z.string(),
});
export type IceServer = z.infer<typeof iceServerSchema>;

export const joinVoiceAck = z.object({
    channelId: z.string(),
    iceServers: z.array(iceServerSchema),
    routerRtpCapabilities: opaque,
    producers: z.array(remoteProducerSchema),
    participants: z.array(participantSchema),
    // This account was in a call on another client, which just lost it to this one.
    moved: z.boolean(),
});
export type JoinVoiceAck = z.infer<typeof joinVoiceAck>;

export const transportStatsSchema = z.object({
    id: z.string(),
    direction: z.enum(['send', 'recv']),
    iceState: z.string(),
    dtlsState: z.string(),
    bytesReceived: z.number(),
    bytesSent: z.number(),
    recvBitrate: z.number(),
    sendBitrate: z.number(),
    iceSelectedTuple: z
        .object({
            localAddress: z.string().optional(),
            localPort: z.number(),
            remoteIp: z.string().optional(),
            remotePort: z.number().optional(),
            protocol: z.string(),
        })
        .nullable(),
});
export type TransportStats = z.infer<typeof transportStatsSchema>;

export function layerForWidth(width: number): 0 | 1 | 2 {
    if (width < 320) return 0;
    if (width < 720) return 1;
    return 2;
}
