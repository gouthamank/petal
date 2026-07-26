"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const express_1 = __importDefault(require("express"));
const http_1 = __importDefault(require("http"));
const socket_io_1 = require("socket.io");
const mediasoup = __importStar(require("mediasoup"));
// eslint-disable-next-line @typescript-eslint/no-require-imports -- module.exports singleton, see channelManager.ts
const config = require('./mediasoupConfig');
// eslint-disable-next-line @typescript-eslint/no-require-imports -- module.exports singleton, see channelManager.ts
const channels = require('./channelManager');
const app = (0, express_1.default)();
const server = http_1.default.createServer(app);
const io = new socket_io_1.Server(server, {
    cors: { origin: process.env.CORS_ORIGIN || '*', methods: ['GET', 'POST'] },
});
let router;
async function start() {
    const worker = await mediasoup.createWorker(config.worker);
    worker.on('died', () => {
        console.error('mediasoup worker died');
        process.exit(1);
    });
    router = await worker.createRouter({ mediaCodecs: config.router.mediaCodecs });
    console.log('mediasoup router created');
    const port = Number(process.env.PORT) || 3000;
    server.listen(port, '0.0.0.0', () => console.log(`Server listening on port ${port}`));
}
function broadcastChannelState() {
    io.emit('channel-list-state', channels.getVoiceChannelSnapshot());
}
io.on('connection', (socket) => {
    console.log('connected:', socket.id);
    // Send static channel list + live membership snapshot on connect
    socket.emit('channel-definitions', channels.getChannelList());
    socket.emit('channel-list-state', channels.getVoiceChannelSnapshot());
    // ── Voice channel join / leave ──────────────────────────────────────────
    socket.on('join-voice-channel', async ({ channelId, username }, callback) => {
        const ch = channels.getVoiceChannel(channelId);
        if (!ch) {
            callback?.({ error: 'Unknown channel' });
            return;
        }
        // Leave current voice channel first if already in one
        const prevChannelId = channels.getPeerVoiceChannelId(socket.id);
        if (prevChannelId)
            _leavePeer(socket.id, prevChannelId);
        channels.addPeer(channelId, socket.id, username);
        socket.join(`voice:${channelId}`);
        console.log(`${username} joined voice:${channelId}`);
        callback?.({
            routerRtpCapabilities: router.rtpCapabilities,
            producers: channels.getProducersExcluding(channelId, socket.id),
        });
        broadcastChannelState();
    });
    socket.on('leave-voice-channel', () => {
        const channelId = channels.getPeerVoiceChannelId(socket.id);
        if (!channelId)
            return;
        _leavePeer(socket.id, channelId);
        broadcastChannelState();
    });
    // ── WebRTC signaling (scoped to peer's current voice channel) ───────────
    socket.on('create-transport', async ({ direction }, callback) => {
        void direction;
        try {
            const ch = channels.getPeerVoiceChannel(socket.id);
            if (!ch) {
                callback({ error: 'Not in a voice channel' });
                return;
            }
            const transport = await router.createWebRtcTransport(config.webRtcTransport);
            if (config.maxIncomingBitrate)
                await transport.setMaxIncomingBitrate(config.maxIncomingBitrate);
            const peer = ch.peers.get(socket.id);
            if (peer)
                peer.transportIds.push(transport.id);
            ch.transports.set(transport.id, transport);
            callback({
                id: transport.id,
                iceParameters: transport.iceParameters,
                iceCandidates: transport.iceCandidates,
                dtlsParameters: transport.dtlsParameters,
            });
        }
        catch (err) {
            callback({ error: err.message });
        }
    });
    socket.on('connect-transport', async ({ transportId, dtlsParameters }, callback) => {
        try {
            const ch = channels.getPeerVoiceChannel(socket.id);
            if (!ch) {
                callback({ error: 'Not in a voice channel' });
                return;
            }
            const transport = ch.transports.get(transportId);
            await transport?.connect({ dtlsParameters });
            callback({});
        }
        catch (err) {
            callback({ error: err.message });
        }
    });
    socket.on('produce', async ({ transportId, kind, rtpParameters, appData }, callback) => {
        try {
            const ch = channels.getPeerVoiceChannel(socket.id);
            if (!ch) {
                callback({ error: 'Not in a voice channel' });
                return;
            }
            const transport = ch.transports.get(transportId);
            if (!transport) {
                callback({ error: 'Unknown transport' });
                return;
            }
            const producer = await transport.produce({ kind, rtpParameters, appData });
            ch.producers.set(producer.id, { producer, peerId: socket.id, appData });
            const peer = ch.peers.get(socket.id);
            if (peer)
                peer.producerIds.push(producer.id);
            if (appData?.type === 'screen') {
                if (ch.screenShare) {
                    const old = ch.producers.get(ch.screenShare.producerId);
                    if (old) {
                        old.producer.close();
                        ch.producers.delete(ch.screenShare.producerId);
                    }
                    io.sockets.sockets.get(ch.screenShare.peerId)?.emit('screen-share-superseded');
                    io.to(`voice:${ch.id}`).emit('screen-share-ended');
                }
                ch.screenShare = { producerId: producer.id, peerId: socket.id };
            }
            if (kind === 'video' && !appData?.type) {
                producer.on('videoorientationchange', ({ rotation }) => {
                    socket.to(`voice:${ch.id}`).emit('video-orientation', { peerId: socket.id, rotation });
                });
            }
            callback({ producerId: producer.id });
            socket.to(`voice:${ch.id}`).emit('new-producer', {
                producerId: producer.id,
                peerId: socket.id,
                username: peer?.username,
                appData,
            });
        }
        catch (err) {
            callback({ error: err.message });
        }
    });
    // Closes a single producer (e.g. camera disabled client-side)
    socket.on('close-producer', ({ producerId }) => {
        const ch = channels.getPeerVoiceChannel(socket.id);
        if (!ch)
            return;
        const data = ch.producers.get(producerId);
        if (!data || data.peerId !== socket.id)
            return;
        data.producer.close();
        ch.producers.delete(producerId);
        const peer = ch.peers.get(socket.id);
        if (peer)
            peer.producerIds = peer.producerIds.filter((id) => id !== producerId);
        socket.to(`voice:${ch.id}`).emit('producer-closed', { producerId });
    });
    socket.on('stop-screen-share', () => {
        const ch = channels.getPeerVoiceChannel(socket.id);
        if (!ch || ch.screenShare?.peerId !== socket.id)
            return;
        const { producerId } = ch.screenShare;
        const data = ch.producers.get(producerId);
        if (data) {
            data.producer.close();
            ch.producers.delete(producerId);
        }
        ch.screenShare = null;
        io.to(`voice:${ch.id}`).emit('screen-share-ended');
    });
    socket.on('consume', async ({ producerId, rtpCapabilities, transportId }, callback) => {
        try {
            const ch = channels.getPeerVoiceChannel(socket.id);
            if (!ch) {
                callback({ error: 'Not in a voice channel' });
                return;
            }
            if (!router.canConsume({ producerId, rtpCapabilities })) {
                callback({ error: 'cannot consume' });
                return;
            }
            const transport = ch.transports.get(transportId);
            if (!transport) {
                callback({ error: 'Unknown transport' });
                return;
            }
            const consumer = await transport.consume({ producerId, rtpCapabilities, paused: true });
            ch.consumers.set(consumer.id, consumer);
            callback({
                id: consumer.id,
                producerId: consumer.producerId,
                kind: consumer.kind,
                rtpParameters: consumer.rtpParameters,
            });
        }
        catch (err) {
            callback({ error: err.message });
        }
    });
    socket.on('resume-consumer', async ({ consumerId }, callback) => {
        try {
            const ch = channels.getPeerVoiceChannel(socket.id);
            const consumer = ch?.consumers.get(consumerId);
            if (consumer)
                await consumer.resume();
            callback({});
        }
        catch (err) {
            callback({ error: err.message });
        }
    });
    socket.on('producer-state', ({ kind, paused }) => {
        const ch = channels.getPeerVoiceChannel(socket.id);
        if (!ch)
            return;
        socket.to(`voice:${ch.id}`).emit('peer-producer-state', { peerId: socket.id, kind, paused });
    });
    // ── Text channel chat ───────────────────────────────────────────────────
    socket.on('chat-message', ({ channelId, text }) => {
        const ch = channels.getTextChannel(channelId);
        if (!ch || !text?.trim())
            return;
        // Resolve username from the peer's current voice channel, or fall back
        const voiceCh = channels.getPeerVoiceChannel(socket.id);
        const username = voiceCh?.peers.get(socket.id)?.username ?? 'Unknown';
        const message = { username, text: text.trim(), timestamp: Date.now() };
        channels.addTextMessage(channelId, message);
        socket.broadcast.emit('chat-message', { channelId, ...message });
    });
    // ── Disconnect ──────────────────────────────────────────────────────────
    socket.on('disconnect', () => {
        const channelId = channels.getPeerVoiceChannelId(socket.id);
        if (channelId) {
            _leavePeer(socket.id, channelId);
            broadcastChannelState();
        }
    });
});
function _leavePeer(socketId, channelId) {
    const ch = channels.getVoiceChannel(channelId);
    if (ch?.screenShare?.peerId === socketId) {
        ch.screenShare = null;
        io.to(`voice:${channelId}`).emit('screen-share-ended');
    }
    channels.removePeer(socketId);
    io.to(`voice:${channelId}`).emit('peer-left', { peerId: socketId });
    io.sockets.sockets.get(socketId)?.leave(`voice:${channelId}`);
}
start().catch((err) => {
    console.error(err);
    process.exit(1);
});
