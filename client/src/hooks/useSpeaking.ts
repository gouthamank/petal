import { useState, useEffect } from 'react';

// Returns true when the given stream's audio level exceeds the speaking threshold.
// Mirrors the AudioContext analysis in VideoTile but as a reusable hook.
export function useSpeaking(stream: MediaStream | null, audioMuted: boolean): boolean {
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    if (!stream || audioMuted) {
      setSpeaking(false);
      return;
    }
    const audioTrack = stream.getAudioTracks()[0];
    if (!audioTrack) return;

    const ctx = new AudioContext();
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.6;
    source.connect(analyser);

    const data = new Uint8Array(analyser.frequencyBinCount);
    let rafId: number;
    let offTimer: ReturnType<typeof setTimeout>;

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
  }, [stream, audioMuted]);

  return speaking;
}
