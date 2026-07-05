import { useState, useEffect, useCallback } from 'react';
import socket from '../socket';

// Manages channel list state and navigation. No WebRTC here.
export function useChannels() {
  const [textChannels, setTextChannels] = useState([]);   // [{ id, name }]
  const [voiceChannels, setVoiceChannels] = useState([]); // [{ id, name }]
  const [voiceMembers, setVoiceMembers] = useState({});   // { channelId: [username] }
  const [activeTextChannelId, setActiveTextChannelId] = useState(null);
  const [activeVoiceChannelId, setActiveVoiceChannelId] = useState(null);

  useEffect(() => {
    socket.on('channel-definitions', ({ textChannels: tc, voiceChannels: vc }) => {
      setTextChannels(tc);
      setVoiceChannels(vc);
      // Default to the first text channel
      setActiveTextChannelId((prev) => prev ?? tc[0]?.id ?? null);
    });

    socket.on('channel-list-state', (snapshot) => {
      setVoiceMembers(snapshot);
    });

    return () => {
      socket.off('channel-definitions');
      socket.off('channel-list-state');
    };
  }, []);

  const switchTextChannel = useCallback((id) => {
    setActiveTextChannelId(id);
  }, []);

  // joinVoiceChannel just updates local navigation state.
  // The actual WebRTC join is handled by useVoiceChannel when activeVoiceChannelId changes.
  const joinVoiceChannel = useCallback((id) => {
    setActiveVoiceChannelId(id);
  }, []);

  const leaveVoiceChannel = useCallback(() => {
    setActiveVoiceChannelId(null);
  }, []);

  return {
    textChannels,
    voiceChannels,
    voiceMembers,
    activeTextChannelId,
    activeVoiceChannelId,
    switchTextChannel,
    joinVoiceChannel,
    leaveVoiceChannel,
  };
}
