// Signaling event contract shared with the client (client/src/events.ts).
// Keep these two files in sync — see CLAUDE.md's Signaling Events table.
// mediasoup-specific payload shapes here use the `mediasoup` package's types;
// the client mirror uses `mediasoup-client`'s equivalents (structurally the
// same RTP/ICE/DTLS shapes, but nominally different packages, so they can't
// share a single cross-package import without a workspace).
import type { types } from 'mediasoup';
import type {
  ChannelList,
  VoiceChannelSnapshot,
  ExcludedProducer,
  ProducerAppData,
} from '@/channelManager';

export interface AckError {
  error: string;
}

export interface NewProducerInfo {
  producerId: string;
  peerId: string;
  username: string | undefined;
  appData: ProducerAppData;
}

export interface ServerToClientEvents {
  'channel-definitions': (list: ChannelList) => void;
  'channel-list-state': (snapshot: VoiceChannelSnapshot) => void;
  'new-producer': (info: NewProducerInfo) => void;
  'producer-closed': (data: { producerId: string }) => void;
  'peer-left': (data: { peerId: string }) => void;
  'peer-producer-state': (data: { peerId: string; kind: types.MediaKind; paused: boolean }) => void;
  'screen-share-ended': () => void;
  'screen-share-superseded': () => void;
  'video-orientation': (data: { peerId: string; rotation: number }) => void;
  'chat-message': (data: {
    channelId: string;
    username: string;
    text: string;
    timestamp: number;
  }) => void;
}

export interface ClientToServerEvents {
  'join-voice-channel': (
    data: { channelId: string; username: string },
    callback?: (
      res:
        { routerRtpCapabilities: types.RtpCapabilities; producers: ExcludedProducer[] } | AckError,
    ) => void,
  ) => void;
  'leave-voice-channel': () => void;
  'create-transport': (
    data: { direction: 'send' | 'recv' },
    callback: (
      res:
        | {
            id: string;
            iceParameters: types.IceParameters;
            iceCandidates: types.IceCandidate[];
            dtlsParameters: types.DtlsParameters;
          }
        | AckError,
    ) => void,
  ) => void;
  'connect-transport': (
    data: { transportId: string; dtlsParameters: types.DtlsParameters },
    callback: (res: object | AckError) => void,
  ) => void;
  produce: (
    data: {
      transportId: string;
      kind: types.MediaKind;
      rtpParameters: types.RtpParameters;
      appData: ProducerAppData;
    },
    callback: (res: { producerId: string } | AckError) => void,
  ) => void;
  'close-producer': (data: { producerId: string }) => void;
  'stop-screen-share': () => void;
  consume: (
    data: { producerId: string; rtpCapabilities: types.RtpCapabilities; transportId: string },
    callback: (
      res:
        | {
            id: string;
            producerId: string;
            kind: types.MediaKind;
            rtpParameters: types.RtpParameters;
          }
        | AckError,
    ) => void,
  ) => void;
  'resume-consumer': (
    data: { consumerId: string },
    callback: (res: object | AckError) => void,
  ) => void;
  'producer-state': (data: { kind: types.MediaKind; paused: boolean }) => void;
  'chat-message': (data: { channelId: string; text: string }) => void;
}
