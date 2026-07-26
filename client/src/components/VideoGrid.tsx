import { useState, useEffect } from 'react';
import VideoTile from '@/components/VideoTile';
import type { PeerState, ScreenShareState } from '@/hooks/useVoiceChannel';

function MaximizeIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className="w-4 h-4"
    >
      <path
        fillRule="evenodd"
        d="M15 3.75a.75.75 0 0 1 .75-.75h4.5a.75.75 0 0 1 .75.75v4.5a.75.75 0 0 1-1.5 0V5.56l-3.97 3.97a.75.75 0 1 1-1.06-1.06l3.97-3.97h-2.69a.75.75 0 0 1-.75-.75Zm-12 0A.75.75 0 0 1 3.75 3h4.5a.75.75 0 0 1 0 1.5H5.56l3.97 3.97a.75.75 0 0 1-1.06 1.06L4.5 5.56v2.69a.75.75 0 0 1-1.5 0v-4.5Zm11.47 11.78a.75.75 0 1 1 1.06-1.06l3.97 3.97v-2.69a.75.75 0 0 1 1.5 0v4.5a.75.75 0 0 1-.75.75h-4.5a.75.75 0 0 1 0-1.5h2.69l-3.97-3.97Zm-4.94-1.06a.75.75 0 0 1 0 1.06L5.56 19.5h2.69a.75.75 0 0 1 0 1.5h-4.5a.75.75 0 0 1-.75-.75v-4.5a.75.75 0 0 1 1.5 0v2.69l3.97-3.97a.75.75 0 0 1 1.06 0Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function MinimizeIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className="w-4 h-4"
    >
      <path
        fillRule="evenodd"
        d="M3.22 3.22a.75.75 0 0 1 1.06 0l3.97 3.97V4.5a.75.75 0 0 1 1.5 0V9a.75.75 0 0 1-.75.75H4.5a.75.75 0 0 1 0-1.5h2.69L3.22 4.28a.75.75 0 0 1 0-1.06Zm17.56 0a.75.75 0 0 1 0 1.06l-3.97 3.97h2.69a.75.75 0 0 1 0 1.5H15a.75.75 0 0 1-.75-.75V4.5a.75.75 0 0 1 1.5 0v2.69l3.97-3.97a.75.75 0 0 1 1.06 0ZM3.75 15a.75.75 0 0 1 .75-.75H9a.75.75 0 0 1 .75.75v4.5a.75.75 0 0 1-1.5 0v-2.69l-3.97 3.97a.75.75 0 0 1-1.06-1.06l3.97-3.97H4.5a.75.75 0 0 1-.75-.75Zm10.5 0a.75.75 0 0 1 .75-.75h4.5a.75.75 0 0 1 0 1.5h-2.69l3.97 3.97a.75.75 0 1 1-1.06 1.06l-3.97-3.97v2.69a.75.75 0 0 1-1.5 0V15Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

interface VideoGridProps {
  localStream: MediaStream | null;
  localUsername: string;
  peers: Map<string, PeerState>;
  audioMuted: boolean;
  videoMuted: boolean;
  screenShare: ScreenShareState | null;
}

export default function VideoGrid({
  localStream,
  localUsername,
  peers,
  audioMuted,
  videoMuted,
  screenShare,
}: VideoGridProps) {
  const [screenMaximized, setScreenMaximized] = useState(false);
  const remotePeers = Array.from(peers.entries());
  const total = 1 + remotePeers.length;
  const gridCols = total === 1 ? 'grid-cols-1' : 'grid-cols-2';

  // Reset maximized state when screen share ends
  useEffect(() => {
    if (!screenShare) setScreenMaximized(false);
  }, [screenShare]);

  const cameraTiles = (
    <>
      <VideoTile
        stream={localStream}
        username={localUsername}
        isLocal
        audioMuted={audioMuted}
        videoMuted={videoMuted}
      />
      {remotePeers.map(
        ([
          peerId,
          { username, stream, audioMuted: pA, videoMuted: pV, rotation: pR, leaving: pL },
        ]) => (
          <VideoTile
            key={peerId}
            stream={stream}
            username={username}
            isLocal={false}
            audioMuted={pA}
            videoMuted={pV}
            rotation={pR}
            leaving={pL}
          />
        ),
      )}
    </>
  );

  const iconBtnClass =
    'absolute top-2 right-2 z-10 bg-black/60 hover:bg-black/80 text-white p-1.5 rounded-lg transition-colors';

  if (screenShare && screenMaximized) {
    return (
      <div className="flex gap-3 w-full max-w-6xl" style={{ height: '80vh' }}>
        {/* Main screen share panel */}
        <div className="flex-1 relative min-w-0">
          <VideoTile
            stream={screenShare.stream}
            username={`${screenShare.username}'s screen`}
            isScreen
            className="absolute inset-0 bg-gray-800 rounded-xl overflow-hidden flex items-center justify-center"
          />
          <button
            onClick={() => setScreenMaximized(false)}
            className={iconBtnClass}
            title="Restore"
          >
            <MinimizeIcon />
          </button>
        </div>
        {/* Camera sidebar */}
        <div className={`w-24 sm:w-44 shrink-0 flex flex-col gap-2 overflow-y-auto`}>
          {cameraTiles}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 w-full max-w-4xl">
      {screenShare && (
        <div className="relative">
          <VideoTile
            stream={screenShare.stream}
            username={`${screenShare.username}'s screen`}
            isScreen
          />
          <button
            onClick={() => setScreenMaximized(true)}
            className={iconBtnClass}
            title="Maximize"
          >
            <MaximizeIcon />
          </button>
        </div>
      )}
      <div className={`grid ${gridCols} gap-3`}>{cameraTiles}</div>
    </div>
  );
}
