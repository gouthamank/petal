"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const TEXT_CHANNELS = [
    { id: 'general', name: 'general' },
    { id: 'random', name: 'random' },
];
const VOICE_CHANNELS = [{ id: 'lounge', name: 'Lounge' }];
class ChannelManager {
    textChannels;
    voiceChannels;
    peerChannel;
    constructor() {
        this.textChannels = new Map(TEXT_CHANNELS.map((c) => [c.id, { ...c, messages: [] }]));
        this.voiceChannels = new Map(VOICE_CHANNELS.map((c) => [
            c.id,
            {
                id: c.id,
                name: c.name,
                peers: new Map(),
                transports: new Map(),
                producers: new Map(),
                consumers: new Map(),
                screenShare: null,
            },
        ]));
        // Track which voice channel each socket is in (socketId -> channelId)
        this.peerChannel = new Map();
    }
    // ── Text channels ─────────────────────────────────────────────────────────
    getTextChannel(channelId) {
        return this.textChannels.get(channelId) ?? null;
    }
    addTextMessage(channelId, message) {
        const ch = this.textChannels.get(channelId);
        if (ch)
            ch.messages.push(message);
    }
    // ── Voice channels ────────────────────────────────────────────────────────
    getVoiceChannel(channelId) {
        return this.voiceChannels.get(channelId) ?? null;
    }
    // Returns the voice channel the socket is currently in, or null
    getPeerVoiceChannel(socketId) {
        const channelId = this.peerChannel.get(socketId);
        return channelId ? (this.voiceChannels.get(channelId) ?? null) : null;
    }
    getPeerVoiceChannelId(socketId) {
        return this.peerChannel.get(socketId) ?? null;
    }
    addPeer(channelId, socketId, username) {
        const ch = this.voiceChannels.get(channelId);
        if (!ch)
            return;
        ch.peers.set(socketId, { username, transportIds: [], producerIds: [] });
        this.peerChannel.set(socketId, channelId);
    }
    // Cleans up all resources for a socket in its current voice channel.
    // Returns the channelId it was removed from, or null.
    removePeer(socketId) {
        const channelId = this.peerChannel.get(socketId);
        if (!channelId)
            return null;
        const ch = this.voiceChannels.get(channelId);
        if (!ch) {
            this.peerChannel.delete(socketId);
            return channelId;
        }
        const peer = ch.peers.get(socketId);
        if (peer) {
            for (const transportId of peer.transportIds) {
                const transport = ch.transports.get(transportId);
                if (transport) {
                    transport.close();
                    ch.transports.delete(transportId);
                }
            }
            for (const [producerId, data] of ch.producers.entries()) {
                if (data.peerId === socketId)
                    ch.producers.delete(producerId);
            }
            ch.peers.delete(socketId);
        }
        this.peerChannel.delete(socketId);
        return channelId;
    }
    getProducersExcluding(channelId, socketId) {
        const ch = this.voiceChannels.get(channelId);
        if (!ch)
            return [];
        const result = [];
        for (const [producerId, data] of ch.producers.entries()) {
            if (data.peerId === socketId)
                continue;
            const peer = ch.peers.get(data.peerId);
            result.push({
                producerId,
                peerId: data.peerId,
                username: peer?.username,
                appData: data.appData,
            });
        }
        return result;
    }
    // ── Snapshot for clients ──────────────────────────────────────────────────
    // Returns a plain object describing every voice channel's current membership.
    // Sent to all clients whenever anyone joins or leaves.
    getVoiceChannelSnapshot() {
        const snapshot = {};
        for (const [channelId, ch] of this.voiceChannels.entries()) {
            snapshot[channelId] = Array.from(ch.peers.values()).map((p) => p.username);
        }
        return snapshot;
    }
    // Returns the static channel definitions (id + name) for initial load.
    getChannelList() {
        return {
            textChannels: Array.from(this.textChannels.values()).map(({ id, name }) => ({ id, name })),
            voiceChannels: Array.from(this.voiceChannels.values()).map(({ id, name }) => ({ id, name })),
        };
    }
}
module.exports = new ChannelManager();
