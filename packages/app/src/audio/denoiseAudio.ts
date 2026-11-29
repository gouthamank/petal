export interface DenoisedStream {
  processedTrack: MediaStreamTrack;
  replaceSource(newRawTrack: MediaStreamTrack): void;
  cleanup(): void;
}

export async function createDenoisedStream(
  rawAudioTrack: MediaStreamTrack,
): Promise<DenoisedStream> {
  const ctx = new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' });
  await ctx.audioWorklet.addModule('/denoise-worklet.js');

  let sourceNode = ctx.createMediaStreamSource(new MediaStream([rawAudioTrack]));
  const workletNode = new AudioWorkletNode(ctx, 'denoise-processor');
  const destNode = ctx.createMediaStreamDestination();

  sourceNode.connect(workletNode).connect(destNode);

  return {
    // A MediaStreamAudioDestinationNode's stream always has exactly one audio track.
    processedTrack: destNode.stream.getAudioTracks()[0]!,
    replaceSource(newRawTrack: MediaStreamTrack) {
      sourceNode.disconnect();
      sourceNode = ctx.createMediaStreamSource(new MediaStream([newRawTrack]));
      sourceNode.connect(workletNode);
    },
    cleanup() {
      workletNode.port.postMessage({ type: 'destroy' });
      sourceNode.disconnect();
      workletNode.disconnect();
      ctx.close();
    },
  };
}
