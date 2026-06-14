class Room {
  constructor() {
    this.peers = new Map();      // socketId -> { username, transportIds, producerIds }
    this.transports = new Map(); // transportId -> transport
    this.producers = new Map();  // producerId -> { producer, peerId, appData }
    this.consumers = new Map();  // consumerId -> consumer
    this.screenShare = null;     // { producerId, peerId } | null
  }

  addPeer(socketId, username) {
    this.peers.set(socketId, { username, transportIds: [], producerIds: [] });
  }

  removePeer(socketId) {
    const peer = this.peers.get(socketId);
    if (!peer) return;

    for (const transportId of peer.transportIds) {
      const transport = this.transports.get(transportId);
      if (transport) {
        transport.close();
        this.transports.delete(transportId);
      }
    }

    for (const [producerId, data] of this.producers.entries()) {
      if (data.peerId === socketId) this.producers.delete(producerId);
    }

    this.peers.delete(socketId);
  }

  isFull() {
    return this.peers.size >= 4;
  }

  // Returns all producers NOT belonging to the given peer
  getProducersExcluding(socketId) {
    const result = [];
    for (const [producerId, data] of this.producers.entries()) {
      if (data.peerId === socketId) continue;
      const peer = this.peers.get(data.peerId);
      result.push({ producerId, peerId: data.peerId, username: peer?.username, appData: data.appData });
    }
    return result;
  }
}

module.exports = new Room();
