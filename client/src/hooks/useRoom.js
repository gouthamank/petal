import { useState, useRef, useCallback, useEffect } from 'react';
import { Device } from 'mediasoup-client';
import socket from '../socket';
import { createDenoisedStream } from '../audio/denoiseAudio';

export function useRoom() {
  const [localStream, setLocalStream] = useState(null);
  const [peers, setPeers] = useState(new Map()); // peerId -> { username, stream, audioMuted, videoMuted }
  const [error, setError] = useState(null);
  const [joined, setJoined] = useState(false);
  const [audioMuted, setAudioMuted] = useState(false);
  const [videoMuted, setVideoMuted] = useState(false);
  const [screenShare, setScreenShare] = useState(null); // { peerId, username, stream } | null
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [messages, setMessages] = useState([]); // { username, text, timestamp, isLocal }

  const deviceRef = useRef(null);
  const sendTransportRef = useRef(null);
  const recvTransportRef = useRef(null);
  const videoProducerRef = useRef(null);
  const audioProducerRef = useRef(null);
  const screenProducerRef = useRef(null);
  // Tracks accumulated per peer so we can rebuild the MediaStream each time a new track arrives
  const peerTracksRef = useRef(new Map()); // peerId -> { username, tracks: [] }
  const localUsernameRef = useRef(null); // stable ref so sendMessage doesn't go stale
  const denoiseRef = useRef(null); // { processedTrack, replaceSource, cleanup }

  // Wraps the create-transport signaling round-trip and wires the transport events
  const createTransport = useCallback((direction) => {
    return new Promise((resolve, reject) => {
      socket.emit('create-transport', { direction }, (params) => {
        if (params.error) { reject(new Error(params.error)); return; }

        const transport =
          direction === 'send'
            ? deviceRef.current.createSendTransport(params)
            : deviceRef.current.createRecvTransport(params);

        // Fired when the transport needs to connect (first produce/consume)
        transport.on('connect', ({ dtlsParameters }, callback, errback) => {
          socket.emit('connect-transport', { transportId: transport.id, dtlsParameters }, (res) => {
            if (res?.error) errback(new Error(res.error));
            else callback();
          });
        });

        // Only send transports fire 'produce'
        if (direction === 'send') {
          transport.on('produce', ({ kind, rtpParameters, appData }, callback, errback) => {
            socket.emit('produce', { transportId: transport.id, kind, rtpParameters, appData }, (res) => {
              if (res?.error) errback(new Error(res.error));
              else callback({ id: res.producerId });
            });
          });
        }

        resolve(transport);
      });
    });
  }, []);

  const consumeProducer = useCallback(async ({ producerId, peerId, username, appData }) => {
    const recvTransport = recvTransportRef.current;
    if (!recvTransport || !deviceRef.current) return;

    // Ask the server to create a Consumer for us
    const consumerParams = await new Promise((resolve, reject) => {
      socket.emit(
        'consume',
        {
          producerId,
          rtpCapabilities: deviceRef.current.rtpCapabilities,
          transportId: recvTransport.id,
        },
        (params) => {
          if (params.error) reject(new Error(params.error));
          else resolve(params);
        }
      );
    });

    // Create the local consumer — this negotiates RTP and returns a MediaStreamTrack
    const consumer = await recvTransport.consume(consumerParams);

    // The server starts consumers paused; resume to start receiving media
    await new Promise((resolve) => {
      socket.emit('resume-consumer', { consumerId: consumer.id }, resolve);
    });

    // Screen share tracks go to their own state slot, not the camera grid
    if (appData?.type === 'screen') {
      setScreenShare({ peerId, username, stream: new MediaStream([consumer.track]) });
      return;
    }

    // Accumulate the track for this peer and build a fresh MediaStream
    if (!peerTracksRef.current.has(peerId)) {
      peerTracksRef.current.set(peerId, { username, tracks: [] });
    }
    const peerEntry = peerTracksRef.current.get(peerId);
    // Replace any existing track of the same kind to avoid duplicates on reconnect
    peerEntry.tracks = peerEntry.tracks.filter((t) => t.kind !== consumer.track.kind);
    peerEntry.tracks.push(consumer.track);

    setPeers((prev) => {
      const next = new Map(prev);
      const data = peerTracksRef.current.get(peerId);
      const existing = prev.get(peerId) || {};
      next.set(peerId, {
        username: data.username,
        stream: new MediaStream(data.tracks),
        audioMuted: existing.audioMuted ?? false,
        videoMuted: existing.videoMuted ?? false,
      });
      return next;
    });
  }, []);

  const sendMessage = useCallback((text) => {
    if (!text.trim()) return;
    setMessages((prev) => [...prev, { username: localUsernameRef.current, text: text.trim(), timestamp: Date.now(), isLocal: true }]);
    socket.emit('chat-message', { text });
  }, []);

  const join = useCallback(
    async (username) => {
      try {
        localUsernameRef.current = username;
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        setLocalStream(stream);

        socket.emit('join-room', { username });

        socket.once('room-full', () => {
          setError('Room is full (max 4 participants).');
          stream.getTracks().forEach((t) => t.stop());
          setLocalStream(null);
        });

        socket.once('room-joined', async ({ routerRtpCapabilities, producers }) => {
          // 1. Load router capabilities into a mediasoup Device
          const device = new Device();
          await device.load({ routerRtpCapabilities });
          deviceRef.current = device;

          // 2. Create the send transport and start producing local tracks
          const sendTransport = await createTransport('send');
          sendTransportRef.current = sendTransport;

          const rawAudioTrack = stream.getAudioTracks()[0];
          let producerAudioTrack = rawAudioTrack;
          if (rawAudioTrack) {
            try {
              const denoise = await createDenoisedStream(rawAudioTrack);
              denoiseRef.current = denoise;
              producerAudioTrack = denoise.processedTrack;
            } catch (e) {
              console.warn('Noise suppression unavailable, using raw audio:', e);
            }
          }

          for (const track of stream.getTracks()) {
            const producerTrack = track.kind === 'audio' ? producerAudioTrack : track;
            const producer = await sendTransport.produce({ track: producerTrack });
            if (track.kind === 'video') videoProducerRef.current = producer;
            else audioProducerRef.current = producer;
          }

          // 3. Create the recv transport for incoming streams
          const recvTransport = await createTransport('recv');
          recvTransportRef.current = recvTransport;

          // 4. Consume all producers already in the room
          for (const producerInfo of producers) {
            await consumeProducer(producerInfo);
          }

          setJoined(true);
        });

        socket.on('new-producer', (producerInfo) => {
          consumeProducer(producerInfo);
        });

        socket.on('peer-left', ({ peerId }) => {
          // Mark leaving so the exit animation plays before the tile is removed
          setPeers((prev) => {
            const peer = prev.get(peerId);
            if (!peer) return prev;
            const next = new Map(prev);
            next.set(peerId, { ...peer, leaving: true });
            return next;
          });
          setTimeout(() => {
            peerTracksRef.current.delete(peerId);
            setPeers((prev) => {
              const next = new Map(prev);
              next.delete(peerId);
              return next;
            });
          }, 260);
          setScreenShare((s) => (s?.peerId === peerId ? null : s));
        });

        socket.on('screen-share-ended', () => setScreenShare(null));

        socket.on('screen-share-superseded', () => {
          screenProducerRef.current?.track.stop();
          screenProducerRef.current?.close();
          screenProducerRef.current = null;
          setIsScreenSharing(false);
          socket.emit('stop-screen-share');
        });

        socket.on('peer-producer-state', ({ peerId, kind, paused }) => {
          setPeers((prev) => {
            const peer = prev.get(peerId);
            if (!peer) return prev;
            const next = new Map(prev);
            next.set(peerId, {
              ...peer,
              audioMuted: kind === 'audio' ? paused : peer.audioMuted,
              videoMuted: kind === 'video' ? paused : peer.videoMuted,
            });
            return next;
          });
        });

        socket.on('video-orientation', ({ peerId, rotation }) => {
          setPeers((prev) => {
            const peer = prev.get(peerId);
            if (!peer) return prev;
            const next = new Map(prev);
            next.set(peerId, { ...peer, rotation });
            return next;
          });
        });

        socket.on('chat-message', ({ username, text, timestamp }) => {
          setMessages((prev) => [...prev, { username, text, timestamp, isLocal: false }]);
        });
      } catch (err) {
        setError(err.message);
      }
    },
    [createTransport, consumeProducer]
  );

  const stopScreenShare = useCallback(() => {
    screenProducerRef.current?.track.stop();
    screenProducerRef.current?.close();
    screenProducerRef.current = null;
    setIsScreenSharing(false);
    socket.emit('stop-screen-share');
  }, []);

  const startScreenShare = useCallback(async () => {
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
    const track = stream.getVideoTracks()[0];
    track.onended = () => stopScreenShare();
    screenProducerRef.current = await sendTransportRef.current.produce({ track, appData: { type: 'screen' } });
    setIsScreenSharing(true);
  }, [stopScreenShare]);

  const toggleMic = useCallback(() => {
    setAudioMuted((muted) => {
      const next = !muted;
      if (audioProducerRef.current) audioProducerRef.current.track.enabled = !next;
      socket.emit('producer-state', { kind: 'audio', paused: next });
      return next;
    });
  }, []);

  const toggleCamera = useCallback(() => {
    setVideoMuted((muted) => {
      const next = !muted;
      if (videoProducerRef.current) videoProducerRef.current.track.enabled = !next;
      socket.emit('producer-state', { kind: 'video', paused: next });
      return next;
    });
  }, []);

  const switchDevice = useCallback(async (kind, deviceId) => {
    const constraints =
      kind === 'video'
        ? { video: { deviceId: { exact: deviceId } }, audio: false }
        : { video: false, audio: { deviceId: { exact: deviceId } } };

    const newStream = await navigator.mediaDevices.getUserMedia(constraints);
    const newTrack = newStream.getTracks()[0];

    if (kind === 'audio' && denoiseRef.current) {
      denoiseRef.current.replaceSource(newTrack);
    } else {
      const producer = kind === 'video' ? videoProducerRef.current : audioProducerRef.current;
      if (producer) await producer.replaceTrack({ track: newTrack });
    }

    setLocalStream((prev) => {
      prev.getTracks().filter((t) => t.kind === kind).forEach((t) => t.stop());
      const kept = prev.getTracks().filter((t) => t.kind !== kind);
      return new MediaStream([...kept, newTrack]);
    });
  }, []);

  // Clean up socket listeners on unmount
  useEffect(() => {
    return () => {
      denoiseRef.current?.cleanup();
      socket.off('new-producer');
      socket.off('peer-left');
      socket.off('peer-producer-state');
      socket.off('screen-share-ended');
      socket.off('screen-share-superseded');
      socket.off('room-full');
      socket.off('room-joined');
      socket.off('video-orientation');
      socket.off('chat-message');
    };
  }, []);

  return { localStream, peers, error, joined, join, switchDevice, audioMuted, videoMuted, toggleMic, toggleCamera, screenShare, isScreenSharing, startScreenShare, stopScreenShare, messages, sendMessage };
}
