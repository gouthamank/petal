import { useState, useRef, useCallback, useEffect } from 'react';
import { Device } from 'mediasoup-client';
import socket from '../socket';
import { createDenoisedStream } from '../audio/denoiseAudio';

// All WebRTC logic for the active voice channel.
// channelId: string | null — pass null to stay disconnected.
// username:  string — the local user's display name.
export function useVoiceChannel(channelId, username) {
  const [localStream, setLocalStream] = useState(null);    // audio-only unless camera enabled
  const [peers, setPeers] = useState(new Map());           // peerId -> { username, stream, audioMuted, videoMuted }
  const [audioMuted, setAudioMuted] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [screenShare, setScreenShare] = useState(null);    // { peerId, username, stream } | null
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [error, setError] = useState(null);

  // Per-channel text messages: Map<channelId, message[]>
  const [messagesByChannel, setMessagesByChannel] = useState({});

  const deviceRef = useRef(null);
  const sendTransportRef = useRef(null);
  const recvTransportRef = useRef(null);
  const audioProducerRef = useRef(null);
  const videoProducerRef = useRef(null);
  const screenProducerRef = useRef(null);
  const preferredVideoDeviceIdRef = useRef(null); // camera chosen while camera is off; applied on enable
  const peerTracksRef = useRef(new Map()); // peerId -> { username, tracks[] }
  const denoiseRef = useRef(null);
  const channelIdRef = useRef(null); // stable ref for callbacks
  const usernameRef = useRef(username);
  usernameRef.current = username;

  const createTransport = useCallback((direction) => {
    return new Promise((resolve, reject) => {
      socket.emit('create-transport', { direction }, (params) => {
        if (params.error) { reject(new Error(params.error)); return; }

        const transport =
          direction === 'send'
            ? deviceRef.current.createSendTransport(params)
            : deviceRef.current.createRecvTransport(params);

        transport.on('connect', ({ dtlsParameters }, callback, errback) => {
          socket.emit('connect-transport', { transportId: transport.id, dtlsParameters }, (res) => {
            if (res?.error) errback(new Error(res.error));
            else callback();
          });
        });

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

  const consumeProducer = useCallback(async ({ producerId, peerId, username: peerUsername, appData }) => {
    const recvTransport = recvTransportRef.current;
    if (!recvTransport || !deviceRef.current) return;

    const consumerParams = await new Promise((resolve, reject) => {
      socket.emit(
        'consume',
        { producerId, rtpCapabilities: deviceRef.current.rtpCapabilities, transportId: recvTransport.id },
        (params) => {
          if (params.error) reject(new Error(params.error));
          else resolve(params);
        }
      );
    });

    const consumer = await recvTransport.consume(consumerParams);
    await new Promise((resolve) => {
      socket.emit('resume-consumer', { consumerId: consumer.id }, resolve);
    });

    if (appData?.type === 'screen') {
      setScreenShare({ peerId, username: peerUsername, stream: new MediaStream([consumer.track]) });
      return;
    }

    if (!peerTracksRef.current.has(peerId)) {
      peerTracksRef.current.set(peerId, { username: peerUsername, tracks: [] });
    }
    const peerEntry = peerTracksRef.current.get(peerId);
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

  // ── Join / leave ──────────────────────────────────────────────────────────

  const joinChannel = useCallback(async (id) => {
    try {
      setError(null);
      channelIdRef.current = id;

      // Audio only — camera starts off
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      setLocalStream(stream);

      await new Promise((resolve, reject) => {
        socket.emit('join-voice-channel', { channelId: id, username: usernameRef.current }, (res) => {
          if (res?.error) reject(new Error(res.error));
          else resolve(res);
        });
      }).then(async ({ routerRtpCapabilities, producers }) => {
        const device = new Device();
        await device.load({ routerRtpCapabilities });
        deviceRef.current = device;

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
            console.warn('Noise suppression unavailable:', e);
          }
        }

        audioProducerRef.current = await sendTransport.produce({ track: producerAudioTrack });

        const recvTransport = await createTransport('recv');
        recvTransportRef.current = recvTransport;

        for (const producerInfo of producers) {
          await consumeProducer(producerInfo);
        }
      });

      // Register socket listeners for this session
      socket.on('new-producer', consumeProducer);

      socket.on('producer-closed', ({ producerId }) => {
        setPeers((prev) => {
          // Find which peer owned this producer and rebuild their stream without it
          for (const [peerId, entry] of peerTracksRef.current.entries()) {
            const before = entry.tracks.length;
            // We don't track producerId→track directly; drop by checking consumer association
            // The safest approach: mark videoMuted for the peer whose video disappeared
          }
          return prev;
        });
      });

      socket.on('peer-left', ({ peerId }) => {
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

    } catch (err) {
      setError(err.message);
    }
  }, [createTransport, consumeProducer]);

  const leaveChannel = useCallback(() => {
    socket.emit('leave-voice-channel');

    denoiseRef.current?.cleanup();
    denoiseRef.current = null;

    audioProducerRef.current?.close();
    audioProducerRef.current = null;
    videoProducerRef.current?.close();
    videoProducerRef.current = null;
    screenProducerRef.current?.close();
    screenProducerRef.current = null;

    sendTransportRef.current?.close();
    sendTransportRef.current = null;
    recvTransportRef.current?.close();
    recvTransportRef.current = null;

    localStream?.getTracks().forEach((t) => t.stop());
    setLocalStream(null);
    setPeers(new Map());
    peerTracksRef.current.clear();
    deviceRef.current = null;
    channelIdRef.current = null;

    setCameraEnabled(false);
    setIsScreenSharing(false);
    setScreenShare(null);
    setAudioMuted(false);

    _offVoiceListeners();
  }, [localStream]);

  function _offVoiceListeners() {
    socket.off('new-producer');
    socket.off('producer-closed');
    socket.off('peer-left');
    socket.off('peer-producer-state');
    socket.off('screen-share-ended');
    socket.off('screen-share-superseded');
    socket.off('video-orientation');
  }

  // Re-join when channelId prop changes
  useEffect(() => {
    if (channelId === null) {
      if (channelIdRef.current !== null) leaveChannel();
      return;
    }
    if (channelId !== channelIdRef.current) {
      if (channelIdRef.current !== null) leaveChannel();
      joinChannel(channelId);
    }
  }, [channelId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (channelIdRef.current) leaveChannel();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // chat-message listener is always active — text channels work regardless of voice state
  useEffect(() => {
    const handler = ({ channelId: msgChannelId, username: u, text, timestamp }) => {
      setMessagesByChannel((prev) => ({
        ...prev,
        [msgChannelId]: [...(prev[msgChannelId] ?? []), { username: u, text, timestamp, isLocal: false }],
      }));
    };
    socket.on('chat-message', handler);
    return () => socket.off('chat-message', handler);
  }, []);

  // ── Camera enable / disable ───────────────────────────────────────────────

  const enableCamera = useCallback(async () => {
    if (videoProducerRef.current || !sendTransportRef.current) return;
    try {
      const preferredId = preferredVideoDeviceIdRef.current;
      const video = preferredId ? { deviceId: { exact: preferredId } } : true;
      const stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
      const track = stream.getVideoTracks()[0];

      videoProducerRef.current = await sendTransportRef.current.produce({ track });
      videoProducerRef.current.on('trackended', disableCamera);

      // Merge video track into localStream for local preview
      setLocalStream((prev) => {
        if (!prev) return new MediaStream([track]);
        return new MediaStream([...prev.getTracks(), track]);
      });
      setCameraEnabled(true);
      socket.emit('producer-state', { kind: 'video', paused: false });
    } catch (err) {
      console.error('enableCamera failed:', err);
    }
  }, []);

  const disableCamera = useCallback(() => {
    if (!videoProducerRef.current) return;
    const producerId = videoProducerRef.current.id;
    videoProducerRef.current.track?.stop();
    videoProducerRef.current.close();
    videoProducerRef.current = null;
    socket.emit('close-producer', { producerId });

    setLocalStream((prev) => {
      if (!prev) return prev;
      const kept = prev.getTracks().filter((t) => t.kind !== 'video');
      return kept.length ? new MediaStream(kept) : new MediaStream([prev.getAudioTracks()[0]].filter(Boolean));
    });
    setCameraEnabled(false);
  }, []);

  // ── Mic / camera mute toggles ─────────────────────────────────────────────

  const toggleMic = useCallback(() => {
    setAudioMuted((muted) => {
      const next = !muted;
      if (audioProducerRef.current) audioProducerRef.current.track.enabled = !next;
      socket.emit('producer-state', { kind: 'audio', paused: next });
      return next;
    });
  }, []);

  const toggleCamera = useCallback(() => {
    if (!cameraEnabled) {
      enableCamera();
    } else {
      disableCamera();
    }
  }, [cameraEnabled, enableCamera, disableCamera]);

  // ── Screen share ──────────────────────────────────────────────────────────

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

  // ── Device switching ──────────────────────────────────────────────────────

  const switchDevice = useCallback(async (kind, deviceId) => {
    // Remember the chosen camera so it survives a disable/enable cycle.
    // If the camera is currently off there's no producer to swap, so just
    // record the preference and apply it when the camera is next enabled —
    // don't power on the hardware for a track with no producer.
    if (kind === 'video') {
      preferredVideoDeviceIdRef.current = deviceId;
      if (!videoProducerRef.current) return;
    }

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
      prev?.getTracks().filter((t) => t.kind === kind).forEach((t) => t.stop());
      const kept = prev?.getTracks().filter((t) => t.kind !== kind) ?? [];
      return new MediaStream([...kept, newTrack]);
    });
  }, []);

  // ── Chat ──────────────────────────────────────────────────────────────────

  const sendMessage = useCallback((channelId, text) => {
    if (!text.trim()) return;
    const message = { username: usernameRef.current, text: text.trim(), timestamp: Date.now(), isLocal: true };
    setMessagesByChannel((prev) => ({
      ...prev,
      [channelId]: [...(prev[channelId] ?? []), message],
    }));
    socket.emit('chat-message', { channelId, text });
  }, []);

  return {
    localStream,
    peers,
    error,
    audioMuted,
    cameraEnabled,
    screenShare,
    isScreenSharing,
    messagesByChannel,
    toggleMic,
    toggleCamera,
    enableCamera,
    disableCamera,
    startScreenShare,
    stopScreenShare,
    switchDevice,
    sendMessage,
    leaveChannel,
  };
}
