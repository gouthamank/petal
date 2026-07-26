import DevicePicker from '@/components/DevicePicker';

function MicIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className="w-4 h-4"
    >
      <path d="M8.25 4.5a3.75 3.75 0 1 1 7.5 0v8.25a3.75 3.75 0 1 1-7.5 0V4.5Z" />
      <path d="M6 10.5a.75.75 0 0 1 .75.75v1.5a5.25 5.25 0 1 0 10.5 0v-1.5a.75.75 0 0 1 1.5 0v1.5a6.751 6.751 0 0 1-6 6.709v2.041h3a.75.75 0 0 1 0 1.5h-7.5a.75.75 0 0 1 0-1.5h3v-2.041a6.751 6.751 0 0 1-6-6.709v-1.5A.75.75 0 0 1 6 10.5Z" />
    </svg>
  );
}

function MicOffIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className="w-4 h-4"
    >
      <path d="M8.25 4.5a3.75 3.75 0 1 1 7.5 0v8.25a3.75 3.75 0 1 1-7.5 0V4.5Z" />
      <path d="M6 10.5a.75.75 0 0 1 .75.75v1.5a5.25 5.25 0 1 0 10.5 0v-1.5a.75.75 0 0 1 1.5 0v1.5a6.751 6.751 0 0 1-6 6.709v2.041h3a.75.75 0 0 1 0 1.5h-7.5a.75.75 0 0 1 0-1.5h3v-2.041a6.751 6.751 0 0 1-6-6.709v-1.5A.75.75 0 0 1 6 10.5Z" />
      <line
        x1="3"
        y1="3"
        x2="21"
        y2="21"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CameraIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className="w-4 h-4"
    >
      <path d="M12 9a3.75 3.75 0 1 0 0 7.5A3.75 3.75 0 0 0 12 9Z" />
      <path
        fillRule="evenodd"
        d="M9.344 3.071a49.52 49.52 0 0 1 5.312 0c.967.052 1.83.585 2.332 1.39l.821 1.317c.24.383.645.643 1.11.71.386.054.77.113 1.152.177 1.432.239 2.429 1.493 2.429 2.909V18a3 3 0 0 1-3 3h-15a3 3 0 0 1-3-3V9.574c0-1.416.997-2.67 2.429-2.909.382-.064.766-.123 1.151-.178a1.56 1.56 0 0 0 1.11-.71l.822-1.315a2.942 2.942 0 0 1 2.332-1.39ZM6.75 12.75a5.25 5.25 0 1 1 10.5 0 5.25 5.25 0 0 1-10.5 0Zm12-1.5a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function CameraOffIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className="w-4 h-4"
    >
      <path
        fillRule="evenodd"
        d="M2.47 2.47a.75.75 0 0 1 1.06 0l18 18a.75.75 0 1 1-1.06 1.06L2.47 3.53a.75.75 0 0 1 0-1.06Z"
        clipRule="evenodd"
      />
      <path
        fillRule="evenodd"
        d="M9.344 3.071a49.52 49.52 0 0 1 5.312 0c.967.052 1.83.585 2.332 1.39l.821 1.317c.24.383.645.643 1.11.71.386.054.77.113 1.152.177 1.432.239 2.429 1.493 2.429 2.909v.001l-1.5-1.5v-.001c0-.476-.334-.898-.804-.976a49.026 49.026 0 0 0-1.152-.177 3.06 3.06 0 0 1-2.19-1.398l-.82-1.315a1.442 1.442 0 0 0-1.143-.68 48.02 48.02 0 0 0-5.19 0 1.442 1.442 0 0 0-1.142.68l-.822 1.315A3.06 3.06 0 0 1 5.55 6.63a49.01 49.01 0 0 0-1.151.177C3.834 6.885 3.5 7.307 3.5 7.783V18a1.5 1.5 0 0 0 1.5 1.5h10.94l1.5 1.5H5a3 3 0 0 1-3-3V9.574c0-1.416.997-2.67 2.429-2.909.382-.064.766-.123 1.151-.178a1.56 1.56 0 0 0 1.11-.71l.822-1.315a2.942 2.942 0 0 1 2.332-1.39Z"
        clipRule="evenodd"
      />
      <path d="M19.5 9.574c0-.204-.02-.405-.058-.6L21 10.532V18a3 3 0 0 1-3 3h-.94l-1.5-1.5H18a1.5 1.5 0 0 0 1.5-1.5V9.574Z" />
    </svg>
  );
}

function ScreenShareIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className="w-4 h-4"
    >
      <path
        fillRule="evenodd"
        d="M2.25 5.25a3 3 0 0 0-3 3v10.5a3 3 0 0 0 3 3h15a3 3 0 0 0 3-3v-10.5a3 3 0 0 0-3-3H2.25Zm7.5 10.5a.75.75 0 0 1 0-1.5h.75V12a.75.75 0 0 1 1.5 0v2.25h.75a.75.75 0 0 1 0 1.5h-3Z"
        clipRule="evenodd"
      />
      <path d="M12 3.75a.75.75 0 0 0-1.5 0v.75H9a.75.75 0 0 0 0 1.5h6a.75.75 0 0 0 0-1.5h-1.5v-.75Z" />
    </svg>
  );
}

function PhoneOffIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className="w-4 h-4"
    >
      <path
        fillRule="evenodd"
        d="M1.5 4.5a3 3 0 0 1 3-3h1.372c.86 0 1.61.586 1.819 1.42l1.105 4.423a1.875 1.875 0 0 1-.694 1.955l-1.293.97c-.135.101-.164.249-.126.352a11.285 11.285 0 0 0 6.697 6.697c.103.038.25.009.352-.126l.97-1.293a1.875 1.875 0 0 1 1.955-.694l4.423 1.105c.834.209 1.42.959 1.42 1.82V19.5a3 3 0 0 1-3 3h-2.25C8.552 22.5 1.5 15.448 1.5 6.75V4.5Z"
        clipRule="evenodd"
      />
      <path
        fillRule="evenodd"
        d="M2.47 2.47a.75.75 0 0 1 1.06 0l18 18a.75.75 0 1 1-1.06 1.06l-18-18a.75.75 0 0 1 0-1.06Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function SpeakerSmallIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className="w-3.5 h-3.5"
    >
      <path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06Z" />
    </svg>
  );
}

interface VoiceCallBarProps {
  channelName: string;
  localStream: MediaStream | null;
  audioMuted: boolean;
  cameraEnabled: boolean;
  isScreenSharing: boolean;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onStartScreenShare: () => void;
  onStopScreenShare: () => void;
  onLeave: () => void;
  switchDevice: (kind: 'audio' | 'video', deviceId: string) => Promise<void>;
  selectedVideoDeviceId: string | null;
}

export default function VoiceCallBar({
  channelName,
  localStream,
  audioMuted,
  cameraEnabled,
  isScreenSharing,
  onToggleMic,
  onToggleCamera,
  onStartScreenShare,
  onStopScreenShare,
  onLeave,
  switchDevice,
  selectedVideoDeviceId,
}: VoiceCallBarProps) {
  const canScreenShare = !!navigator.mediaDevices?.getDisplayMedia;

  const btnBase =
    'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors border';
  const btnActive = `${btnBase} bg-sol-base3 border-sol-base1/50 hover:bg-sol-base2 text-sol-base01`;
  const btnMuted = `${btnBase} bg-sol-red border-sol-red hover:bg-sol-orange hover:border-sol-orange text-white`;

  return (
    <div className="h-14 shrink-0 bg-sol-base2 border-t border-sol-base1/30 flex items-center px-3 sm:px-4 gap-2 sm:gap-3">
      {/* Connected label — hidden on mobile (top bar shows the channel name there) */}
      <div className="hidden sm:flex items-center gap-1.5 text-sol-cyan min-w-0 mr-2">
        <SpeakerSmallIcon />
        <span className="text-xs font-medium truncate">{channelName}</span>
        <span className="hidden sm:inline text-xs text-sol-base1 shrink-0">· Connected</span>
      </div>

      {/* Controls */}
      <div className="flex items-center gap-1.5 sm:gap-2 flex-1">
        <button
          onClick={onToggleMic}
          className={audioMuted ? btnMuted : btnActive}
          title={audioMuted ? 'Unmute' : 'Mute'}
        >
          {audioMuted ? <MicOffIcon /> : <MicIcon />}
          <span className="hidden sm:inline">{audioMuted ? 'Unmute' : 'Mute'}</span>
        </button>

        <button
          onClick={onToggleCamera}
          className={cameraEnabled ? btnActive : btnMuted}
          title={cameraEnabled ? 'Stop Camera' : 'Start Camera'}
        >
          {cameraEnabled ? <CameraIcon /> : <CameraOffIcon />}
          <span className="hidden sm:inline">{cameraEnabled ? 'Camera' : 'Camera off'}</span>
        </button>

        {canScreenShare && (
          <button
            onClick={isScreenSharing ? onStopScreenShare : onStartScreenShare}
            className={isScreenSharing ? btnMuted : btnActive}
            title={isScreenSharing ? 'Stop Sharing' : 'Share Screen'}
          >
            <ScreenShareIcon />
            <span className="hidden sm:inline">{isScreenSharing ? 'Stop Share' : 'Share'}</span>
          </button>
        )}

        <DevicePicker
          localStream={localStream}
          switchDevice={switchDevice}
          selectedVideoDeviceId={selectedVideoDeviceId}
        />
      </div>

      {/* Disconnect */}
      <button
        onClick={onLeave}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium bg-sol-red hover:bg-sol-orange text-white border border-sol-red hover:border-sol-orange transition-colors shrink-0"
        title="Disconnect"
      >
        <PhoneOffIcon />
        <span className="hidden sm:inline">Leave</span>
      </button>
    </div>
  );
}
