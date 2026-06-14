import React, { useState, useEffect } from 'react';

export default function DevicePicker({ localStream, switchDevice }) {
  const [videoInputs, setVideoInputs] = useState([]);
  const [audioInputs, setAudioInputs] = useState([]);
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

  // Sync selections with the active stream tracks
  useEffect(() => {
    if (!localStream) return;
    const vTrack = localStream.getVideoTracks()[0];
    const aTrack = localStream.getAudioTracks()[0];
    if (vTrack) setActiveVideo(vTrack.getSettings().deviceId ?? '');
    if (aTrack) setActiveAudio(aTrack.getSettings().deviceId ?? '');
  }, [localStream]);

  const handleVideoChange = async (e) => {
    const id = e.target.value;
    setActiveVideo(id);
    await switchDevice('video', id);
  };

  const handleAudioChange = async (e) => {
    const id = e.target.value;
    setActiveAudio(id);
    await switchDevice('audio', id);
  };

  const selectClass =
    'bg-gray-800 text-gray-200 text-sm rounded-lg px-3 py-1.5 border border-gray-700 ' +
    'focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer max-w-[200px] truncate';

  return (
    <div className="flex gap-3 items-center flex-wrap justify-center">
      {videoInputs.length > 0 && (
        <select value={activeVideo} onChange={handleVideoChange} className={selectClass} title="Camera">
          {videoInputs.map((d) => (
            <option key={d.deviceId} value={d.deviceId}>
              {d.label || `Camera ${d.deviceId.slice(0, 6)}`}
            </option>
          ))}
        </select>
      )}
      {audioInputs.length > 0 && (
        <select value={activeAudio} onChange={handleAudioChange} className={selectClass} title="Microphone">
          {audioInputs.map((d) => (
            <option key={d.deviceId} value={d.deviceId}>
              {d.label || `Microphone ${d.deviceId.slice(0, 6)}`}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}