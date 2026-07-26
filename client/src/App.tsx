import { useState } from 'react';
import JoinScreen from '@/components/JoinScreen';
import Sidebar from '@/components/Sidebar';
import TextChannelView from '@/components/TextChannelView';
import VideoGrid from '@/components/VideoGrid';
import VoiceCallBar from '@/components/VoiceCallBar';
import { useChannels } from '@/hooks/useChannels';
import { useVoiceChannel } from '@/hooks/useVoiceChannel';

function MenuIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className="w-5 h-5"
    >
      <path
        fillRule="evenodd"
        d="M3 6.75A.75.75 0 0 1 3.75 6h16.5a.75.75 0 0 1 0 1.5H3.75A.75.75 0 0 1 3 6.75Zm0 5.25a.75.75 0 0 1 .75-.75h16.5a.75.75 0 0 1 0 1.5H3.75a.75.75 0 0 1-.75-.75Zm0 5.25a.75.75 0 0 1 .75-.75h16.5a.75.75 0 0 1 0 1.5H3.75a.75.75 0 0 1-.75-.75Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function ChatIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className="w-5 h-5"
    >
      <path
        fillRule="evenodd"
        d="M4.848 2.771A49.144 49.144 0 0 1 12 2.25c2.43 0 4.817.178 7.152.52 1.978.292 3.348 2.024 3.348 3.97v6.02c0 1.946-1.37 3.678-3.348 3.97a48.901 48.901 0 0 1-3.476.383.39.39 0 0 0-.297.17l-2.755 4.133a.75.75 0 0 1-1.248 0l-2.755-4.133a.39.39 0 0 0-.297-.17 48.9 48.9 0 0 1-3.476-.384c-1.978-.29-3.348-2.024-3.348-3.97V6.741c0-1.946 1.37-3.68 3.348-3.97Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className="w-5 h-5"
    >
      <path d="M5.47 5.47a.75.75 0 0 1 1.06 0L12 10.94l5.47-5.47a.75.75 0 1 1 1.06 1.06L13.06 12l5.47 5.47a.75.75 0 1 1-1.06 1.06L12 13.06l-5.47 5.47a.75.75 0 0 1-1.06-1.06L10.94 12 5.47 6.53a.75.75 0 0 1 0-1.06Z" />
    </svg>
  );
}

export default function App() {
  const [username, setUsername] = useState<string | null>(null);
  const [screenShareError, setScreenShareError] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false); // mobile nav drawer
  const [chatOpen, setChatOpen] = useState(false); // mobile in-voice text drawer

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
    selectedVideoDeviceId,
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
  } = useVoiceChannel(activeVoiceChannelId, username ?? '');

  const handleJoin = (name: string) => setUsername(name);

  const handleLeaveVoice = () => {
    leaveChannel();
    leaveVoiceChannel();
  };

  const handleStartScreenShare = async () => {
    setScreenShareError(null);
    try {
      await startScreenShare();
    } catch (err) {
      if ((err as Error).name !== 'NotAllowedError') {
        setScreenShareError(`Screen share failed: ${(err as Error).message}`);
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

  // Mobile: close the nav drawer after picking a channel; open the chat drawer
  // when a text channel is chosen while in a voice call.
  const handleSelectTextChannel = (id: string) => {
    switchTextChannel(id);
    setSidebarOpen(false);
    if (activeVoiceChannelId) setChatOpen(true);
  };
  const handleJoinVoiceChannel = (id: string) => {
    joinVoiceChannel(id);
    setSidebarOpen(false);
  };

  const mobileTitle = inVoice
    ? (activeVoiceChannel?.name ?? 'Voice')
    : activeTextChannel
      ? `# ${activeTextChannel.name}`
      : 'Petal';

  return (
    <div className="flex h-[100dvh] bg-sol-base3 overflow-hidden">
      {/* ── Left sidebar (static on desktop, slide-in drawer on mobile) ── */}
      <Sidebar
        textChannels={textChannels}
        voiceChannels={voiceChannels}
        voiceMembers={voiceMembers}
        activeTextChannelId={activeTextChannelId}
        activeVoiceChannelId={activeVoiceChannelId}
        onSelectTextChannel={handleSelectTextChannel}
        onJoinVoiceChannel={handleJoinVoiceChannel}
        username={username}
        audioMuted={audioMuted}
        localStream={localStream}
        peers={peers}
        isOpen={sidebarOpen}
      />
      {/* Sidebar backdrop (mobile only) */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* ── Main content area ── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Mobile top bar */}
        <div className="md:hidden h-12 shrink-0 flex items-center gap-2 px-3 border-b border-sol-base1/30 bg-sol-base2">
          <button
            onClick={() => setSidebarOpen(true)}
            className="p-1.5 -ml-1.5 text-sol-base01 hover:text-sol-base02"
            aria-label="Open menu"
          >
            <MenuIcon />
          </button>
          <span className="text-sol-base01 font-medium text-sm truncate flex-1">{mobileTitle}</span>
          {inVoice && activeTextChannel && (
            <button
              onClick={() => setChatOpen(true)}
              className="p-1.5 -mr-1.5 text-sol-base01 hover:text-sol-base02"
              aria-label="Open chat"
            >
              <ChatIcon />
            </button>
          )}
        </div>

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

              {/* Text channel panel alongside voice — drawer on mobile, static on desktop */}
              {activeTextChannel && (
                <>
                  {chatOpen && (
                    <div
                      className="fixed inset-0 z-30 bg-black/40 md:hidden"
                      onClick={() => setChatOpen(false)}
                    />
                  )}
                  <div
                    className={`fixed inset-y-0 right-0 z-40 w-80 max-w-[85vw] bg-sol-base3 transform transition-transform duration-200 md:static md:z-auto md:w-72 md:max-w-none md:translate-x-0 md:shrink-0 border-l border-sol-base1/30 flex flex-col min-h-0 ${
                      chatOpen ? 'translate-x-0' : 'translate-x-full'
                    }`}
                  >
                    <button
                      onClick={() => setChatOpen(false)}
                      className="md:hidden absolute top-2 right-2 z-10 p-1.5 text-sol-base1 hover:text-sol-base01"
                      aria-label="Close chat"
                    >
                      <CloseIcon />
                    </button>
                    <TextChannelView
                      channelId={activeTextChannel.id}
                      channelName={activeTextChannel.name}
                      messages={activeMessages}
                      sendMessage={sendMessage}
                    />
                  </div>
                </>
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
            selectedVideoDeviceId={selectedVideoDeviceId}
          />
        )}
      </div>
    </div>
  );
}
