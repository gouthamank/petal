import { useState, useEffect, useCallback } from 'react';
import socket from '@/socket';

export interface ChannelDef {
  id: string;
  name: string;
}

export interface VoiceMembers {
  [channelId: string]: string[];
}

// Manages channel list state and navigation. No WebRTC here.
export function useChannels() {
  const [textChannels, setTextChannels] = useState<ChannelDef[]>([]);
  const [voiceChannels, setVoiceChannels] = useState<ChannelDef[]>([]);
  const [voiceMembers, setVoiceMembers] = useState<VoiceMembers>({});
  const [activeTextChannelId, setActiveTextChannelId] = useState<string | null>(null);
  const [activeVoiceChannelId, setActiveVoiceChannelId] = useState<string | null>(null);

  useEffect(() => {
    socket.on(
      'channel-definitions',
      ({
        textChannels: tc,
        voiceChannels: vc,
      }: {
        textChannels: ChannelDef[];
        voiceChannels: ChannelDef[];
      }) => {
        setTextChannels(tc);
        setVoiceChannels(vc);
        // Default to the first text channel
        setActiveTextChannelId((prev) => prev ?? tc[0]?.id ?? null);
      },
    );

    socket.on('channel-list-state', (snapshot: VoiceMembers) => {
      setVoiceMembers(snapshot);
    });

    return () => {
      socket.off('channel-definitions');
      socket.off('channel-list-state');
    };
  }, []);

  const switchTextChannel = useCallback((id: string) => {
    setActiveTextChannelId(id);
  }, []);

  // joinVoiceChannel just updates local navigation state.
  // The actual WebRTC join is handled by useVoiceChannel when activeVoiceChannelId changes.
  const joinVoiceChannel = useCallback((id: string) => {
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
