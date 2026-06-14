export async function createDenoisedStream(rawAudioTrack) {
  const ctx = new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' });
  await ctx.audioWorklet.addModule('/denoise-worklet.js');

  let sourceNode = ctx.createMediaStreamSource(new MediaStream([rawAudioTrack]));
  const workletNode = new AudioWorkletNode(ctx, 'denoise-processor');
  const destNode = ctx.createMediaStreamDestination();

  sourceNode.connect(workletNode).connect(destNode);

  return {
    processedTrack: destNode.stream.getAudioTracks()[0],
    replaceSource(newRawTrack) {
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
