import React, { useState } from 'react';
import JoinScreen from './components/JoinScreen';
import Sidebar from './components/Sidebar';
import TextChannelView from './components/TextChannelView';
import VideoGrid from './components/VideoGrid';
import VoiceCallBar from './components/VoiceCallBar';
import { useChannels } from './hooks/useChannels';
import { useVoiceChannel } from './hooks/useVoiceChannel';

export default function App() {
  const [username, setUsername] = useState(null);
  const [screenShareError, setScreenShareError] = useState(null);

  const {
    textChannels,
    voiceChannels,
    voiceMembers,
    activeTextChannelId,
    activeVoiceChannelId,
    switchTextChannel,
    joinVoiceChannel,
    leaveVoiceChannel,
  } = useChannels();

  const {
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
    startScreenShare,
    stopScreenShare,
    switchDevice,
    sendMessage,
    leaveChannel,
  } = useVoiceChannel(activeVoiceChannelId, username);

  const handleJoin = (name) => setUsername(name);

  const handleLeaveVoice = () => {
    leaveChannel();
    leaveVoiceChannel();
  };

  const handleStartScreenShare = async () => {
    setScreenShareError(null);
    try {
      await startScreenShare();
    } catch (err) {
      if (err.name !== 'NotAllowedError') {
        setScreenShareError(`Screen share failed: ${err.message}`);
      }
    }
  };

  if (!username) {
    return <JoinScreen onJoin={handleJoin} />;
  }

  const activeTextChannel = textChannels.find((c) => c.id === activeTextChannelId);
  const activeVoiceChannel = voiceChannels.find((c) => c.id === activeVoiceChannelId);
  const activeMessages = activeTextChannelId ? (messagesByChannel[activeTextChannelId] ?? []) : [];
  const inVoice = !!activeVoiceChannelId;

  return (
    <div className="flex h-screen bg-sol-base3 overflow-hidden">
      {/* ── Left sidebar ── */}
      <Sidebar
        textChannels={textChannels}
        voiceChannels={voiceChannels}
        voiceMembers={voiceMembers}
        activeTextChannelId={activeTextChannelId}
        activeVoiceChannelId={activeVoiceChannelId}
        onSelectTextChannel={switchTextChannel}
        onJoinVoiceChannel={joinVoiceChannel}
        username={username}
        audioMuted={audioMuted}
        localStream={localStream}
        peers={peers}
      />

      {/* ── Main content area ── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">

        {/* Content: voice view or text-only */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {inVoice ? (
            <>
              {/* Video grid fills most of the space */}
              <div className="flex-1 flex flex-col items-center justify-center p-4 min-w-0 overflow-hidden">
                {(error || screenShareError) && (
                  <p className="text-sol-red text-sm mb-2">{error || screenShareError}</p>
                )}
                <VideoGrid
                  localStream={localStream}
                  localUsername={username}
                  peers={peers}
                  audioMuted={audioMuted}
                  videoMuted={!cameraEnabled}
                  screenShare={screenShare}
                />
              </div>

              {/* Text channel panel alongside voice */}
              {activeTextChannel && (
                <div className="w-72 shrink-0 border-l border-sol-base1/30 flex flex-col min-h-0">
                  <TextChannelView
                    channelId={activeTextChannel.id}
                    channelName={activeTextChannel.name}
                    messages={activeMessages}
                    sendMessage={sendMessage}
                  />
                </div>
              )}
            </>
          ) : (
            /* No voice — text channel fills everything */
            activeTextChannel && (
              <TextChannelView
                channelId={activeTextChannel.id}
                channelName={activeTextChannel.name}
                messages={activeMessages}
                sendMessage={sendMessage}
              />
            )
          )}
        </div>

        {/* ── Voice call bar — only when in a voice channel ── */}
        {inVoice && activeVoiceChannel && (
          <VoiceCallBar
            channelName={activeVoiceChannel.name}
            localStream={localStream}
            audioMuted={audioMuted}
            cameraEnabled={cameraEnabled}
            isScreenSharing={isScreenSharing}
            onToggleMic={toggleMic}
            onToggleCamera={toggleCamera}
            onStartScreenShare={handleStartScreenShare}
            onStopScreenShare={stopScreenShare}
            onLeave={handleLeaveVoice}
            switchDevice={switchDevice}
          />
        )}
      </div>
    </div>
  );
}
