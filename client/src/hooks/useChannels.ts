import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import socket from '@/socket';

export interface ChannelDef {
  id: string;
  name: string;
}

export interface VoiceMembers {
  [channelId: string]: string[];
}

// Manages channel list state and navigation. Nav state (which text/voice
// channel is active) lives in the URL, not component state, so it survives
// refresh and works with browser back/forward. No WebRTC here.
export function useChannels() {
  const [textChannels, setTextChannels] = useState<ChannelDef[]>([]);
  const [voiceChannels, setVoiceChannels] = useState<ChannelDef[]>([]);
  const [voiceMembers, setVoiceMembers] = useState<VoiceMembers>({});

  const { textChannelId, voiceChannelId } = useParams<{
    textChannelId: string;
    voiceChannelId?: string;
  }>();
  const navigate = useNavigate();

  const activeTextChannelId = textChannelId ?? null;
  const activeVoiceChannelId = voiceChannelId ?? null;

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

  const switchTextChannel = useCallback(
    (id: string) => {
      navigate(activeVoiceChannelId ? `/channels/${id}/voice/${activeVoiceChannelId}` : `/channels/${id}`);
    },
    [navigate, activeVoiceChannelId],
  );

  // joinVoiceChannel just updates the URL. The actual WebRTC join is
  // handled by useVoiceChannel when activeVoiceChannelId changes.
  const joinVoiceChannel = useCallback(
    (id: string) => {
      navigate(`/channels/${activeTextChannelId}/voice/${id}`);
    },
    [navigate, activeTextChannelId],
  );

  const leaveVoiceChannel = useCallback(() => {
    navigate(`/channels/${activeTextChannelId}`);
  }, [navigate, activeTextChannelId]);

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
