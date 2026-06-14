import React, { useState, useEffect } from 'react';
import JoinScreen from './components/JoinScreen';
import VideoGrid from './components/VideoGrid';
import DevicePicker from './components/DevicePicker';
import ChatSidebar from './components/ChatSidebar';
import { useRoom } from './hooks/useRoom';

function MicIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
      <path d="M8.25 4.5a3.75 3.75 0 1 1 7.5 0v8.25a3.75 3.75 0 1 1-7.5 0V4.5Z" />
      <path d="M6 10.5a.75.75 0 0 1 .75.75v1.5a5.25 5.25 0 1 0 10.5 0v-1.5a.75.75 0 0 1 1.5 0v1.5a6.751 6.751 0 0 1-6 6.709v2.041h3a.75.75 0 0 1 0 1.5h-7.5a.75.75 0 0 1 0-1.5h3v-2.041a6.751 6.751 0 0 1-6-6.709v-1.5A.75.75 0 0 1 6 10.5Z" />
    </svg>
  );
}

function MicOffIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
      <path d="M8.25 4.5a3.75 3.75 0 1 1 7.5 0v8.25a3.75 3.75 0 1 1-7.5 0V4.5Z" />
      <path d="M6 10.5a.75.75 0 0 1 .75.75v1.5a5.25 5.25 0 1 0 10.5 0v-1.5a.75.75 0 0 1 1.5 0v1.5a6.751 6.751 0 0 1-6 6.709v2.041h3a.75.75 0 0 1 0 1.5h-7.5a.75.75 0 0 1 0-1.5h3v-2.041a6.751 6.751 0 0 1-6-6.709v-1.5A.75.75 0 0 1 6 10.5Z" />
      <line x1="3" y1="3" x2="21" y2="21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function CameraIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
      <path d="M12 9a3.75 3.75 0 1 0 0 7.5A3.75 3.75 0 0 0 12 9Z" />
      <path fillRule="evenodd" d="M9.344 3.071a49.52 49.52 0 0 1 5.312 0c.967.052 1.83.585 2.332 1.39l.821 1.317c.24.383.645.643 1.11.71.386.054.77.113 1.152.177 1.432.239 2.429 1.493 2.429 2.909V18a3 3 0 0 1-3 3h-15a3 3 0 0 1-3-3V9.574c0-1.416.997-2.67 2.429-2.909.382-.064.766-.123 1.151-.178a1.56 1.56 0 0 0 1.11-.71l.822-1.315a2.942 2.942 0 0 1 2.332-1.39ZM6.75 12.75a5.25 5.25 0 1 1 10.5 0 5.25 5.25 0 0 1-10.5 0Zm12-1.5a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Z" clipRule="evenodd" />
    </svg>
  );
}

function CameraOffIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
      <path fillRule="evenodd" d="M2.47 2.47a.75.75 0 0 1 1.06 0l18 18a.75.75 0 1 1-1.06 1.06L2.47 3.53a.75.75 0 0 1 0-1.06Z" clipRule="evenodd" />
      <path fillRule="evenodd" d="M9.344 3.071a49.52 49.52 0 0 1 5.312 0c.967.052 1.83.585 2.332 1.39l.821 1.317c.24.383.645.643 1.11.71.386.054.77.113 1.152.177 1.432.239 2.429 1.493 2.429 2.909v.001l-1.5-1.5v-.001c0-.476-.334-.898-.804-.976a49.026 49.026 0 0 0-1.152-.177 3.06 3.06 0 0 1-2.19-1.398l-.82-1.315a1.442 1.442 0 0 0-1.143-.68 48.02 48.02 0 0 0-5.19 0 1.442 1.442 0 0 0-1.142.68l-.822 1.315A3.06 3.06 0 0 1 5.55 6.63a49.01 49.01 0 0 0-1.151.177C3.834 6.885 3.5 7.307 3.5 7.783V18a1.5 1.5 0 0 0 1.5 1.5h10.94l1.5 1.5H5a3 3 0 0 1-3-3V9.574c0-1.416.997-2.67 2.429-2.909.382-.064.766-.123 1.151-.178a1.56 1.56 0 0 0 1.11-.71l.822-1.315a2.942 2.942 0 0 1 2.332-1.39Z" clipRule="evenodd" />
      <path d="M19.5 9.574c0-.204-.02-.405-.058-.6L21 10.532V18a3 3 0 0 1-3 3h-.94l-1.5-1.5H18a1.5 1.5 0 0 0 1.5-1.5V9.574Z" />
    </svg>
  );
}

function ScreenShareIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
      <path fillRule="evenodd" d="M2.25 5.25a3 3 0 0 0-3 3v10.5a3 3 0 0 0 3 3h15a3 3 0 0 0 3-3v-10.5a3 3 0 0 0-3-3H2.25Zm7.5 10.5a.75.75 0 0 1 0-1.5h.75V12a.75.75 0 0 1 1.5 0v2.25h.75a.75.75 0 0 1 0 1.5h-3Z" clipRule="evenodd" />
      <path d="M12 3.75a.75.75 0 0 0-1.5 0v.75H9a.75.75 0 0 0 0 1.5h6a.75.75 0 0 0 0-1.5h-1.5v-.75Z" />
    </svg>
  );
}

function ChatBubbleIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
      <path fillRule="evenodd" d="M4.848 2.771A49.144 49.144 0 0 1 12 2.25c2.43 0 4.817.178 7.152.52 1.978.292 3.348 2.024 3.348 3.97v6.02c0 1.946-1.37 3.678-3.348 3.97a48.901 48.901 0 0 1-3.476.383.39.39 0 0 0-.297.17l-2.755 4.133a.75.75 0 0 1-1.248 0l-2.755-4.133a.39.39 0 0 0-.297-.17 48.9 48.9 0 0 1-3.476-.384c-1.978-.29-3.348-2.024-3.348-3.97V6.741c0-1.946 1.37-3.68 3.348-3.97Z" clipRule="evenodd" />
    </svg>
  );
}

export default function App() {
  const [localUsername, setLocalUsername] = useState(null);
  const [screenShareError, setScreenShareError] = useState(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const { localStream, peers, error, joined, join, switchDevice, audioMuted, videoMuted, toggleMic, toggleCamera, screenShare, isScreenSharing, startScreenShare, stopScreenShare, messages, sendMessage } = useRoom();

  useEffect(() => {
    if (messages.length === 0) return;
    if (!chatOpen) setUnread((n) => n + 1);
  }, [messages.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const canScreenShare = !!navigator.mediaDevices?.getDisplayMedia;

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

  const handleJoin = (username) => {
    setLocalUsername(username);
    join(username);
  };

  if (!joined) {
    return <JoinScreen onJoin={handleJoin} error={error} />;
  }

  const btnBase = 'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors border';
  const btnActive = `${btnBase} bg-sol-base2 border-sol-base1/60 hover:bg-sol-base1/20 text-sol-base01`;
  const btnMuted = `${btnBase} bg-sol-red border-sol-red hover:bg-sol-orange hover:border-sol-orange text-white`;

  return (
    <>
      <div className="min-h-screen bg-sol-base3 flex flex-col items-center justify-center p-4 pb-20 gap-4">
        <h1 className="text-sol-base01 text-lg font-medium">
          {1 + peers.size} / 4
        </h1>
        <VideoGrid
          localStream={localStream}
          localUsername={localUsername}
          peers={peers}
          audioMuted={audioMuted}
          videoMuted={videoMuted}
          screenShare={screenShare}
        />
        <div className="flex gap-3 items-center flex-wrap justify-center">
          <button onClick={toggleMic} className={audioMuted ? btnMuted : btnActive}>
            {audioMuted ? <MicOffIcon /> : <MicIcon />}
            {audioMuted ? 'Unmute' : 'Mute'}
          </button>
          <button onClick={toggleCamera} className={videoMuted ? btnMuted : btnActive}>
            {videoMuted ? <CameraOffIcon /> : <CameraIcon />}
            {videoMuted ? 'Start Camera' : 'Stop Camera'}
          </button>
          {canScreenShare && (
            <button onClick={isScreenSharing ? stopScreenShare : handleStartScreenShare} className={isScreenSharing ? btnMuted : btnActive}>
              <ScreenShareIcon />
              {isScreenSharing ? 'Stop Sharing' : 'Share Screen'}
            </button>
          )}
          <DevicePicker localStream={localStream} switchDevice={switchDevice} />
        </div>
        {screenShareError && (
          <p className="text-sol-red text-sm">{screenShareError}</p>
        )}
      </div>

      {/* Chat sidebar — outside the flex column so fixed positioning is unambiguous */}
      <div className={`fixed inset-y-0 right-0 w-80 bg-sol-base2 border-l border-sol-base1/40 shadow-xl z-40 transition-transform duration-300 ease-in-out ${chatOpen ? 'translate-x-0' : 'translate-x-full'}`}>
        <ChatSidebar
          messages={messages}
          sendMessage={sendMessage}
          onClose={() => setChatOpen(false)}
        />
      </div>

      {/* FAB */}
      <button
        onClick={() => { setChatOpen((o) => !o); setUnread(0); }}
        className="fixed bottom-6 right-6 z-50 w-12 h-12 rounded-full bg-sol-blue text-white shadow-lg flex items-center justify-center hover:bg-[#1e7dc4] transition-colors relative"
        aria-label="Toggle chat"
      >
        <ChatBubbleIcon />
        {unread > 0 && !chatOpen && (
          <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-sol-red text-white text-[10px] font-medium flex items-center justify-center">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
    </>
  );
}
