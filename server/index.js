require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const mediasoup = require('mediasoup');
const config = require('./mediasoupConfig');
const room = require('./room');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: process.env.CORS_ORIGIN || '*', methods: ['GET', 'POST'] },
});

let router;

async function start() {
  const worker = await mediasoup.createWorker(config.worker);
  worker.on('died', () => { console.error('mediasoup worker died'); process.exit(1); });

  router = await worker.createRouter({ mediaCodecs: config.router.mediaCodecs });
  console.log('mediasoup router created');

  server.listen(process.env.PORT || 3000, '0.0.0.0', () => console.log(`Server listening on port ${process.env.PORT || 3000}`));
}

io.on('connection', (socket) => {
  console.log('connected:', socket.id);

  socket.on('join-room', ({ username }) => {
    if (room.isFull()) {
      socket.emit('room-full');
      return;
    }

    room.addPeer(socket.id, username);
    console.log(`${username} (${socket.id}) joined — ${room.peers.size}/4`);

    socket.emit('room-joined', {
      routerRtpCapabilities: router.rtpCapabilities,
      producers: room.getProducersExcluding(socket.id),
    });
  });

  socket.on('create-transport', async ({ direction }, callback) => {
    try {
      const transport = await router.createWebRtcTransport(config.webRtcTransport);

      const peer = room.peers.get(socket.id);
      if (peer) peer.transportIds.push(transport.id);
      room.transports.set(transport.id, transport);

      callback({
        id: transport.id,
        iceParameters: transport.iceParameters,
        iceCandidates: transport.iceCandidates,
        dtlsParameters: transport.dtlsParameters,
      });
    } catch (err) {
      callback({ error: err.message });
    }
  });

  socket.on('connect-transport', async ({ transportId, dtlsParameters }, callback) => {
    try {
      const transport = room.transports.get(transportId);
      await transport.connect({ dtlsParameters });
      callback({});
    } catch (err) {
      callback({ error: err.message });
    }
  });

  socket.on('produce', async ({ transportId, kind, rtpParameters, appData }, callback) => {
    try {
      const transport = room.transports.get(transportId);
      const producer = await transport.produce({ kind, rtpParameters, appData });

      room.producers.set(producer.id, { producer, peerId: socket.id, appData });
      const peer = room.peers.get(socket.id);
      if (peer) peer.producerIds.push(producer.id);

      if (appData?.type === 'screen') {
        if (room.screenShare) {
          // Close the superseded screen producer server-side
          const old = room.producers.get(room.screenShare.producerId);
          if (old) { old.producer.close(); room.producers.delete(room.screenShare.producerId); }
          // Tell the old sharer to stop on their end
          io.sockets.sockets.get(room.screenShare.peerId)?.emit('screen-share-superseded');
          // Tell all peers to drop their consumer for the old screen
          io.emit('screen-share-ended');
        }
        room.screenShare = { producerId: producer.id, peerId: socket.id };
      }

      if (kind === 'video' && !appData?.type) {
        producer.on('videoOrientationChanged', ({ rotation }) => {
          socket.broadcast.emit('video-orientation', { peerId: socket.id, rotation });
        });
      }

      callback({ producerId: producer.id });

      socket.broadcast.emit('new-producer', {
        producerId: producer.id,
        peerId: socket.id,
        username: peer?.username,
        appData,
      });
    } catch (err) {
      callback({ error: err.message });
    }
  });

  socket.on('stop-screen-share', () => {
    if (room.screenShare?.peerId !== socket.id) return;
    const { producerId } = room.screenShare;
    const data = room.producers.get(producerId);
    if (data) { data.producer.close(); room.producers.delete(producerId); }
    room.screenShare = null;
    io.emit('screen-share-ended');
  });

  socket.on('consume', async ({ producerId, rtpCapabilities, transportId }, callback) => {
    try {
      if (!router.canConsume({ producerId, rtpCapabilities })) {
        callback({ error: 'cannot consume' });
        return;
      }

      const transport = room.transports.get(transportId);
      const consumer = await transport.consume({ producerId, rtpCapabilities, paused: true });
      room.consumers.set(consumer.id, consumer);

      callback({
        id: consumer.id,
        producerId: consumer.producerId,
        kind: consumer.kind,
        rtpParameters: consumer.rtpParameters,
      });
    } catch (err) {
      callback({ error: err.message });
    }
  });

  socket.on('resume-consumer', async ({ consumerId }, callback) => {
    try {
      const consumer = room.consumers.get(consumerId);
      if (consumer) await consumer.resume();
      callback({});
    } catch (err) {
      callback({ error: err.message });
    }
  });

  socket.on('producer-state', ({ kind, paused }) => {
    socket.broadcast.emit('peer-producer-state', { peerId: socket.id, kind, paused });
  });

  socket.on('chat-message', ({ text }) => {
    const peer = room.peers.get(socket.id);
    if (!peer || !text?.trim()) return;
    socket.broadcast.emit('chat-message', {
      username: peer.username,
      text: text.trim(),
      timestamp: Date.now(),
    });
  });

  socket.on('disconnect', () => {
    const peer = room.peers.get(socket.id);
    if (!peer) return;

    console.log(`${peer.username} (${socket.id}) disconnected`);

    if (room.screenShare?.peerId === socket.id) {
      room.screenShare = null;
      socket.broadcast.emit('screen-share-ended');
    }

    room.removePeer(socket.id);
    socket.broadcast.emit('peer-left', { peerId: socket.id });
  });
});

start().catch((err) => { console.error(err); process.exit(1); });
