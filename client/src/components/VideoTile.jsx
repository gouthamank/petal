import React, { useRef, useEffect, useState } from 'react';

function MicOffIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-3.5 h-3.5">
      <path d="M8.25 4.5a3.75 3.75 0 1 1 7.5 0v8.25a3.75 3.75 0 1 1-7.5 0V4.5Z" />
      <path d="M6 10.5a.75.75 0 0 1 .75.75v1.5a5.25 5.25 0 1 0 10.5 0v-1.5a.75.75 0 0 1 1.5 0v1.5a6.751 6.751 0 0 1-6 6.709v2.041h3a.75.75 0 0 1 0 1.5h-7.5a.75.75 0 0 1 0-1.5h3v-2.041a6.751 6.751 0 0 1-6-6.709v-1.5A.75.75 0 0 1 6 10.5Z" />
      <line x1="3" y1="3" x2="21" y2="21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function CameraOffIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-8 h-8 text-gray-500">
      <path d="M.97 3.97a.75.75 0 0 1 1.06 0l18 18a.75.75 0 0 1-1.06 1.06l-18-18a.75.75 0 0 1 0-1.06Z" />
      <path fillRule="evenodd" d="M14.53 9.53a.75.75 0 0 0-1.06 0l-5 5a.75.75 0 1 0 1.06 1.06l.22-.22V15a3 3 0 0 0 4.28 2.72l1.43 1.43A4.5 4.5 0 0 1 7.5 15v-.69l-3.04-3.04A.75.75 0 0 0 4 11.5v-.25C4 9.01 5.51 7.5 7.25 7.5h.25c0-.28.03-.56.09-.82L14.53 9.53Z" clipRule="evenodd" />
      <path d="M12 5.25A4.5 4.5 0 0 1 16.5 9.75v4.69l1.94 1.94a.75.75 0 0 0 .56-.93V8.5a.75.75 0 0 0-.75-.75h-.75V7a4.5 4.5 0 0 0-4.5-4.5H8.06L12 5.25ZM20.25 11l-1.5-1.5v4l1.5 1.5V11Z" />
    </svg>
  );
}

export default function VideoTile({ stream, username, isLocal, audioMuted, videoMuted, isScreen, rotation = 0, leaving = false, className }) {
  const videoRef = useRef(null);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !stream) return;
    video.srcObject = stream;
    video.muted = isLocal || !!isScreen;
    video.play().catch((err) => {
      if (err.name !== 'AbortError') console.error('video play failed:', err);
    });
  }, [stream, isLocal, isScreen]);

  // Measure audio level to show a speaking border
  useEffect(() => {
    if (!stream || isScreen) return;
    const audioTrack = stream.getAudioTracks()[0];
    if (!audioTrack) return;

    const ctx = new AudioContext();
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.6;
    source.connect(analyser);

    const data = new Uint8Array(analyser.frequencyBinCount);
    let rafId;
    let offTimer;

    const tick = () => {
      analyser.getByteFrequencyData(data);
      const avg = data.reduce((s, v) => s + v, 0) / data.length;
      if (avg > 8) {
        setSpeaking(true);
        clearTimeout(offTimer);
        offTimer = setTimeout(() => setSpeaking(false), 400);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(offTimer);
      source.disconnect();
      ctx.close();
    };
  }, [stream, isScreen]);

  const showSpeaking = speaking && !audioMuted;

  const defaultClass = [
    'relative bg-gray-900 rounded-xl overflow-hidden aspect-video flex items-center justify-center',
    'ring-2 ring-offset-0 transition-[box-shadow] duration-200',
    showSpeaking ? 'ring-[#2aa198]' : 'ring-transparent',
    leaving ? 'animate-tile-exit' : 'animate-tile-enter',
  ].join(' ');

  const wrapperClass = className ?? defaultClass;

  const videoStyle = (rotation === 90 || rotation === 270)
    ? { transform: `rotate(${rotation}deg) scale(${16 / 9})` }
    : rotation === 180
    ? { transform: 'rotate(180deg)' }
    : undefined;

  return (
    <div className={wrapperClass}>
      {stream ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          style={videoStyle}
          className={`w-full h-full ${isScreen ? 'object-contain bg-black' : 'object-cover'}`}
        />
      ) : (
        <div className="text-gray-500 text-sm">No video</div>
      )}

      {!isScreen && videoMuted && (
        <div className="absolute inset-0 bg-gray-900/90 flex items-center justify-center">
          <CameraOffIcon />
        </div>
      )}

      <div className="absolute bottom-2 left-2 flex items-center gap-1.5">
        <div className="bg-black/60 text-white text-xs px-2 py-1 rounded-md">
          {username}
          {isLocal && <span className="ml-1 text-[#2aa198]">(You)</span>}
        </div>
        {!isScreen && audioMuted && (
          <div className="bg-[#dc322f]/90 text-white p-1 rounded-md">
            <MicOffIcon />
          </div>
        )}
      </div>
    </div>
  );
}
