import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';

function GearIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className="w-4 h-4"
    >
      <path
        fillRule="evenodd"
        d="M11.078 2.25c-.917 0-1.699.663-1.85 1.567L9.05 4.889c-.02.12-.115.26-.297.348a7.493 7.493 0 0 0-.986.57c-.166.115-.334.126-.45.083L6.3 5.508a1.875 1.875 0 0 0-2.282.819l-.922 1.597a1.875 1.875 0 0 0 .432 2.385l.84.692c.095.078.17.229.154.43a7.598 7.598 0 0 0 0 1.139c.015.2-.059.352-.153.43l-.841.692a1.875 1.875 0 0 0-.432 2.385l.922 1.597a1.875 1.875 0 0 0 2.282.818l1.019-.382c.115-.043.283-.031.45.082.312.214.641.405.985.57.182.088.277.228.297.35l.178 1.071c.151.904.933 1.567 1.85 1.567h1.844c.916 0 1.699-.663 1.85-1.567l.178-1.072c.02-.12.114-.26.297-.349.344-.165.673-.356.985-.57.167-.113.335-.125.45-.082l1.02.382a1.875 1.875 0 0 0 2.28-.819l.923-1.597a1.875 1.875 0 0 0-.432-2.385l-.84-.692c-.095-.078-.17-.229-.154-.43a7.614 7.614 0 0 0 0-1.139c-.016-.2.059-.352.153-.43l.84-.692c.708-.582.891-1.59.433-2.385l-.922-1.597a1.875 1.875 0 0 0-2.282-.818l-1.019.382c-.115.043-.283.031-.45-.083a7.49 7.49 0 0 0-.985-.57c-.183-.087-.277-.227-.297-.348l-.179-1.072a1.875 1.875 0 0 0-1.85-1.567h-1.843ZM12 15.75a3.75 3.75 0 1 0 0-7.5 3.75 3.75 0 0 0 0 7.5Z"
        clipRule="evenodd"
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
      <path d="M4.5 4.5a3 3 0 0 0-3 3v9a3 3 0 0 0 3 3h8.25a3 3 0 0 0 3-3v-9a3 3 0 0 0-3-3H4.5ZM19.94 18.75l-2.69-2.69V7.94l2.69-2.69c.944-.945 2.56-.276 2.56 1.06v11.38c0 1.336-1.616 2.005-2.56 1.06Z" />
    </svg>
  );
}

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

function CheckIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className="w-4 h-4 shrink-0"
    >
      <path
        fillRule="evenodd"
        d="M19.916 4.626a.75.75 0 0 1 .208 1.04l-9 13.5a.75.75 0 0 1-1.154.114l-6-6a.75.75 0 0 1 1.06-1.06l5.353 5.353 8.493-12.74a.75.75 0 0 1 1.04-.207Z"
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

interface DeviceRowProps {
  label: string;
  active: boolean;
  onSelect: () => void;
}

// One selectable device row.
function DeviceRow({ label, active, onSelect }: DeviceRowProps) {
  return (
    <button
      onClick={onSelect}
      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-left transition-colors ${
        active
          ? 'bg-sol-cyan/15 text-sol-cyan font-medium'
          : 'text-sol-base00 hover:bg-sol-base1/10 hover:text-sol-base01'
      }`}
    >
      <span className="flex-1 truncate">{label}</span>
      {active && <CheckIcon />}
    </button>
  );
}

interface DevicePickerProps {
  localStream: MediaStream | null;
  switchDevice: (kind: 'audio' | 'video', deviceId: string) => Promise<void>;
  selectedVideoDeviceId: string | null;
}

export default function DevicePicker({
  localStream,
  switchDevice,
  selectedVideoDeviceId,
}: DevicePickerProps) {
  const [open, setOpen] = useState(false);
  const [videoInputs, setVideoInputs] = useState<MediaDeviceInfo[]>([]);
  const [audioInputs, setAudioInputs] = useState<MediaDeviceInfo[]>([]);
  const [activeVideo, setActiveVideo] = useState('');
  const [activeAudio, setActiveAudio] = useState('');

  useEffect(() => {
    async function load() {
      const devices = await navigator.mediaDevices.enumerateDevices();
      setVideoInputs(devices.filter((d) => d.kind === 'videoinput'));
      setAudioInputs(devices.filter((d) => d.kind === 'audioinput'));
    }
    load();
    navigator.mediaDevices.addEventListener('devicechange', load);
    return () => navigator.mediaDevices.removeEventListener('devicechange', load);
  }, []);

  useEffect(() => {
    const vTrack = localStream?.getVideoTracks()[0];
    const aTrack = localStream?.getAudioTracks()[0];
    // Prefer the live camera track's device; fall back to the pre-selected camera
    // (chosen on join or while the camera is off) so the picker still reflects it.
    setActiveVideo(vTrack ? (vTrack.getSettings().deviceId ?? '') : (selectedVideoDeviceId ?? ''));
    if (aTrack) setActiveAudio(aTrack.getSettings().deviceId ?? '');
  }, [localStream, selectedVideoDeviceId]);

  // Close on Escape while open
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const selectVideo = async (id: string) => {
    setActiveVideo(id);
    await switchDevice('video', id);
  };
  const selectAudio = async (id: string) => {
    setActiveAudio(id);
    await switchDevice('audio', id);
  };

  const btnClass =
    'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors border ' +
    'bg-sol-base3 border-sol-base1/50 hover:bg-sol-base2 text-sol-base01';

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className={btnClass}
        title="Devices"
        aria-label="Devices"
      >
        <GearIcon />
        <span className="hidden sm:inline">Devices</span>
      </button>

      {open &&
        createPortal(
          <div
            className="fixed inset-0 z-50 bg-black/40 animate-fade-in flex items-end justify-center md:items-center"
            onClick={() => setOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-h-[80vh] overflow-y-auto bg-sol-base2 rounded-t-2xl shadow-lg
                         animate-sheet-up md:w-96 md:max-w-[90vw] md:rounded-2xl md:animate-modal-in"
            >
              {/* Header */}
              <div className="flex items-center justify-between px-4 py-3 border-b border-sol-base1/30 sticky top-0 bg-sol-base2">
                <span className="text-sol-base01 font-semibold">Input devices</span>
                <button
                  onClick={() => setOpen(false)}
                  className="p-1 -mr-1 text-sol-base1 hover:text-sol-base01"
                  aria-label="Close"
                >
                  <CloseIcon />
                </button>
              </div>

              <div className="p-3 flex flex-col gap-4">
                {/* Cameras */}
                {videoInputs.length > 0 && (
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-sol-base1 uppercase tracking-wider px-3 mb-1">
                      <CameraIcon /> Camera
                    </div>
                    <div className="flex flex-col">
                      {videoInputs.map((d) => (
                        <DeviceRow
                          key={d.deviceId}
                          label={d.label || `Camera ${d.deviceId.slice(0, 6)}`}
                          active={d.deviceId === activeVideo}
                          onSelect={() => selectVideo(d.deviceId)}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* Microphones */}
                {audioInputs.length > 0 && (
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-sol-base1 uppercase tracking-wider px-3 mb-1">
                      <MicIcon /> Microphone
                    </div>
                    <div className="flex flex-col">
                      {audioInputs.map((d) => (
                        <DeviceRow
                          key={d.deviceId}
                          label={d.label || `Microphone ${d.deviceId.slice(0, 6)}`}
                          active={d.deviceId === activeAudio}
                          onSelect={() => selectAudio(d.deviceId)}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {videoInputs.length === 0 && audioInputs.length === 0 && (
                  <p className="text-sm text-sol-base1 px-3 py-4 text-center">
                    No input devices found.
                  </p>
                )}
              </div>

              {/* Done — comfortable tap target, mainly for the mobile sheet */}
              <div className="p-3 pt-0">
                <button
                  onClick={() => setOpen(false)}
                  className="w-full py-2.5 rounded-lg bg-sol-blue hover:bg-[#1e7dc4] text-white text-sm font-medium transition-colors"
                >
                  Done
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
