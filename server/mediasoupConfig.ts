import type { types } from 'mediasoup';

export interface MediasoupConfig {
  worker: types.WorkerSettings;
  router: { mediaCodecs: types.RouterRtpCodecCapability[] };
  webRtcTransport: types.WebRtcTransportOptions;
  // Not a WebRtcTransportOptions field — applied via transport.setMaxIncomingBitrate()
  // after creation (see server/index.js). Kept alongside webRtcTransport for config
  // proximity, not because mediasoup accepts it in createWebRtcTransport().
  maxIncomingBitrate: number;
}

const config: MediasoupConfig = {
  worker: {
    rtcMinPort: 10000,
    rtcMaxPort: 10100,
    logLevel: 'warn',
  },
  router: {
    mediaCodecs: [
      {
        kind: 'audio',
        mimeType: 'audio/opus',
        clockRate: 48000,
        channels: 2,
      },
      {
        kind: 'video',
        mimeType: 'video/VP8',
        clockRate: 90000,
        parameters: { 'x-google-start-bitrate': 1000 },
      },
    ],
  },
  webRtcTransport: {
    listenIps: [{ ip: '0.0.0.0', announcedIp: process.env.ANNOUNCED_IP || '127.0.0.1' }],
    enableUdp: true,
    enableTcp: true,
    preferUdp: true,
    initialAvailableOutgoingBitrate: 1000000,
  },
  maxIncomingBitrate: 1500000,
};

module.exports = config;
