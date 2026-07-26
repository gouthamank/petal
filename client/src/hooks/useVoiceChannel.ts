import { useState, useRef, useCallback, useEffect } from 'react';
import { Device } from 'mediasoup-client';
import type { types } from 'mediasoup-client';
import socket from '@/socket';
import { createDenoisedStream, type DenoisedStream } from '@/audio/denoiseAudio';
import type { AckError, NewProducerInfo, ExcludedProducer } from '@/events';

export interface PeerState {
  username: string;
  stream: MediaStream;
  audioMuted: boolean;
  videoMuted: boolean;
  leaving?: boolean;
  rotation?: number;
}

interface PeerTrackEntry {
  username: string;
  tracks: MediaStreamTrack[];
}

export interface ScreenShareState {
  peerId: string;
  username: string;
  stream: MediaStream;
}

export interface ChatMessage {
  username: string;
  text: string;
  timestamp: number;
  isLocal: boolean;
}

interface MessagesByChannel {
  [channelId: string]: ChatMessage[];
}

// All WebRTC logic for the active voice channel.
// channelId: string | null — pass null to stay disconnected.
// username:  string — the local user's display name.
export function useVoiceChannel(channelId: string | null, username: string) {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [peers, setPeers] = useState<Map<string, PeerState>>(new Map());
  const [audioMuted, setAudioMuted] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [selectedVideoDeviceId, setSelectedVideoDeviceId] = useState<string | null>(null);
  const [screenShare, setScreenShare] = useState<ScreenShareState | null>(null);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Per-channel text messages: Map<channelId, message[]>
  const [messagesByChannel, setMessagesByChannel] = useState<MessagesByChannel>({});

  const deviceRef = useRef<types.Device | null>(null);
  const sendTransportRef = useRef<types.Transport | null>(null);
  const recvTransportRef = useRef<types.Transport | null>(null);
  const audioProducerRef = useRef<types.Producer | null>(null);
  const videoProducerRef = useRef<types.Producer | null>(null);
  const screenProducerRef = useRef<types.Producer | null>(null);
  const preferredVideoDeviceIdRef = useRef<string | null>(null); // camera chosen while camera is off; applied on enable
  const peerTracksRef = useRef<Map<string, PeerTrackEntry>>(new Map());
  const denoiseRef = useRef<DenoisedStream | null>(null);
  const channelIdRef = useRef<string | null>(null); // stable ref for callbacks
  const usernameRef = useRef(username);
  usernameRef.current = username;

  const createTransport = useCallback((direction: 'send' | 'recv'): Promise<types.Transport> => {
    return new Promise((resolve, reject) => {
      socket.emit(
        'create-transport',
        { direction },
        (params: types.TransportOptions & AckError) => {
          if (params.error) {
            reject(new Error(params.error));
            return;
          }

          const transport =
            direction === 'send'
              ? deviceRef.current!.createSendTransport(params)
              : deviceRef.current!.createRecvTransport(params);

          transport.on('connect', ({ dtlsParameters }, callback, errback) => {
            socket.emit(
              'connect-transport',
              { transportId: transport.id, dtlsParameters },
              (res?: AckError) => {
                if (res?.error) errback(new Error(res.error));
                else callback();
              },
            );
          });

          if (direction === 'send') {
            transport.on('produce', ({ kind, rtpParameters, appData }, callback, errback) => {
              socket.emit(
                'produce',
                { transportId: transport.id, kind, rtpParameters, appData },
                (res: { producerId: string } & AckError) => {
                  if (res?.error) errback(new Error(res.error));
                  else callback({ id: res.producerId });
                },
              );
            });
          }

          resolve(transport);
        },
      );
    });
  }, []);

  const consumeProducer = useCallback(
    async ({
      producerId,
      peerId,
      username: peerUsername = 'Unknown',
      appData,
    }: NewProducerInfo) => {
      const recvTransport = recvTransportRef.current;
      if (!recvTransport || !deviceRef.current) return;

      const consumerParams = await new Promise<types.ConsumerOptions>((resolve, reject) => {
        socket.emit(
          'consume',
          {
            producerId,
            rtpCapabilities: deviceRef.current!.rtpCapabilities,
            transportId: recvTransport.id,
          },
          (params: types.ConsumerOptions & AckError) => {
            if (params.error) reject(new Error(params.error));
            else resolve(params);
          },
        );
      });

      const consumer = await recvTransport.consume(consumerParams);
      await new Promise<void>((resolve) => {
        socket.emit('resume-consumer', { consumerId: consumer.id }, () => resolve());
      });

      if (appData?.type === 'screen') {
        setScreenShare({
          peerId,
          username: peerUsername,
          stream: new MediaStream([consumer.track]),
        });
        return;
      }

      if (!peerTracksRef.current.has(peerId)) {
        peerTracksRef.current.set(peerId, { username: peerUsername, tracks: [] });
      }
      const peerEntry = peerTracksRef.current.get(peerId)!;
      peerEntry.tracks = peerEntry.tracks.filter((t) => t.kind !== consumer.track.kind);
      peerEntry.tracks.push(consumer.track);

      setPeers((prev) => {
        const next = new Map(prev);
        const data = peerTracksRef.current.get(peerId)!;
        const existing = prev.get(peerId);
        next.set(peerId, {
          username: data.username,
          stream: new MediaStream(data.tracks),
          audioMuted: existing?.audioMuted ?? false,
          videoMuted: existing?.videoMuted ?? false,
        });
        return next;
      });
    },
    [],
  );

  // ── Join / leave ──────────────────────────────────────────────────────────

  const joinChannel = useCallback(
    async (id: string) => {
      try {
        setError(null);
        channelIdRef.current = id;

        // Audio only — camera starts off. Acquiring the mic also grants permission,
        // which lets us enumerate devices to pick the first available camera/mic.
        let stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });

        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          // First real device of a kind, skipping the "default"/"communications" pseudo-entries.
          const firstOf = (kind: MediaDeviceKind) =>
            devices.find(
              (d) =>
                d.kind === kind &&
                d.deviceId &&
                d.deviceId !== 'default' &&
                d.deviceId !== 'communications',
            ) ?? devices.find((d) => d.kind === kind && d.deviceId);

          // Pre-select the first camera so enabling video later uses it (camera stays off on join).
          const firstCam = firstOf('videoinput');
          if (firstCam) {
            preferredVideoDeviceIdRef.current = firstCam.deviceId;
            setSelectedVideoDeviceId(firstCam.deviceId);
          }

          // Ensure the active microphone is the first available one.
          const firstMic = firstOf('audioinput');
          const currentMicId = stream.getAudioTracks()[0]?.getSettings?.().deviceId;
          if (firstMic && currentMicId && firstMic.deviceId !== currentMicId) {
            const preferred = await navigator.mediaDevices.getUserMedia({
              audio: { deviceId: { exact: firstMic.deviceId } },
              video: false,
            });
            stream.getAudioTracks().forEach((t) => t.stop());
            stream = preferred;
          }
        } catch (e) {
          console.warn('Device pre-selection on join failed; using defaults:', e);
        }

        setLocalStream(stream);

        await new Promise<{
          routerRtpCapabilities: types.RtpCapabilities;
          producers: ExcludedProducer[];
        }>((resolve, reject) => {
          socket.emit(
            'join-voice-channel',
            { channelId: id, username: usernameRef.current },
            (
              res: {
                routerRtpCapabilities: types.RtpCapabilities;
                producers: ExcludedProducer[];
              } & AckError,
            ) => {
              if (res?.error) reject(new Error(res.error));
              else resolve(res);
            },
          );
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

        socket.on('producer-closed', () => {
          setPeers((prev) => {
            // Find which peer owned this producer and rebuild their stream without it
            // We don't track producerId→track directly; drop by checking consumer association
            // The safest approach: mark videoMuted for the peer whose video disappeared
            return prev;
          });
        });

        socket.on('peer-left', ({ peerId }: { peerId: string }) => {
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
          screenProducerRef.current?.track?.stop();
          screenProducerRef.current?.close();
          screenProducerRef.current = null;
          setIsScreenSharing(false);
          socket.emit('stop-screen-share');
        });

        socket.on(
          'peer-producer-state',
          ({
            peerId,
            kind,
            paused,
          }: {
            peerId: string;
            kind: 'audio' | 'video';
            paused: boolean;
          }) => {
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
          },
        );

        socket.on(
          'video-orientation',
          ({ peerId, rotation }: { peerId: string; rotation: number }) => {
            setPeers((prev) => {
              const peer = prev.get(peerId);
              if (!peer) return prev;
              const next = new Map(prev);
              next.set(peerId, { ...peer, rotation });
              return next;
            });
          },
        );
      } catch (err) {
        setError((err as Error).message);
      }
    },
    [createTransport, consumeProducer],
  );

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
    preferredVideoDeviceIdRef.current = null;
    setSelectedVideoDeviceId(null);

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
    const handler = ({
      channelId: msgChannelId,
      username: u,
      text,
      timestamp,
    }: {
      channelId: string;
      username: string;
      text: string;
      timestamp: number;
    }) => {
      setMessagesByChannel((prev) => ({
        ...prev,
        [msgChannelId]: [
          ...(prev[msgChannelId] ?? []),
          { username: u, text, timestamp, isLocal: false },
        ],
      }));
    };
    socket.on('chat-message', handler);
    return () => {
      socket.off('chat-message', handler);
    };
  }, []);

  // ── Camera enable / disable ───────────────────────────────────────────────

  const enableCamera = useCallback(async () => {
    if (videoProducerRef.current || !sendTransportRef.current) return;
    try {
      const preferredId = preferredVideoDeviceIdRef.current;
      const video: boolean | MediaTrackConstraints = preferredId
        ? { deviceId: { exact: preferredId } }
        : true;
      const stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
      // getUserMedia with a video constraint guarantees a video track on success.
      const track = stream.getVideoTracks()[0]!;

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
      const audioTrack = prev.getAudioTracks()[0];
      return kept.length ? new MediaStream(kept) : new MediaStream(audioTrack ? [audioTrack] : []);
    });
    setCameraEnabled(false);
  }, []);

  // ── Mic / camera mute toggles ─────────────────────────────────────────────

  const toggleMic = useCallback(() => {
    setAudioMuted((muted) => {
      const next = !muted;
      if (audioProducerRef.current?.track) audioProducerRef.current.track.enabled = !next;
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
    screenProducerRef.current?.track?.stop();
    screenProducerRef.current?.close();
    screenProducerRef.current = null;
    setIsScreenSharing(false);
    socket.emit('stop-screen-share');
  }, []);

  const startScreenShare = useCallback(async () => {
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
    // getDisplayMedia with a video constraint guarantees a video track on success.
    const track = stream.getVideoTracks()[0]!;
    track.onended = () => stopScreenShare();
    screenProducerRef.current = await sendTransportRef.current!.produce({
      track,
      appData: { type: 'screen' },
    });
    setIsScreenSharing(true);
  }, [stopScreenShare]);

  // ── Device switching ──────────────────────────────────────────────────────

  const switchDevice = useCallback(async (kind: 'audio' | 'video', deviceId: string) => {
    // Remember the chosen camera so it survives a disable/enable cycle.
    // If the camera is currently off there's no producer to swap, so just
    // record the preference and apply it when the camera is next enabled —
    // don't power on the hardware for a track with no producer.
    if (kind === 'video') {
      preferredVideoDeviceIdRef.current = deviceId;
      setSelectedVideoDeviceId(deviceId);
      if (!videoProducerRef.current) return;
    }

    const constraints: MediaStreamConstraints =
      kind === 'video'
        ? { video: { deviceId: { exact: deviceId } }, audio: false }
        : { video: false, audio: { deviceId: { exact: deviceId } } };

    const newStream = await navigator.mediaDevices.getUserMedia(constraints);
    // getUserMedia with a single-kind constraint guarantees exactly one track on success.
    const newTrack = newStream.getTracks()[0]!;

    if (kind === 'audio' && denoiseRef.current) {
      denoiseRef.current.replaceSource(newTrack);
    } else {
      const producer = kind === 'video' ? videoProducerRef.current : audioProducerRef.current;
      if (producer) await producer.replaceTrack({ track: newTrack });
    }

    setLocalStream((prev) => {
      prev
        ?.getTracks()
        .filter((t) => t.kind === kind)
        .forEach((t) => t.stop());
      const kept = prev?.getTracks().filter((t) => t.kind !== kind) ?? [];
      return new MediaStream([...kept, newTrack]);
    });
  }, []);

  // ── Chat ──────────────────────────────────────────────────────────────────

  const sendMessage = useCallback((channelId: string, text: string) => {
    if (!text.trim()) return;
    const message: ChatMessage = {
      username: usernameRef.current,
      text: text.trim(),
      timestamp: Date.now(),
      isLocal: true,
    };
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
    selectedVideoDeviceId,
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
