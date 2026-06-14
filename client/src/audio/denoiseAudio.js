export async function createDenoisedStream(rawAudioTrack) {
  const ctx = new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' });
  await ctx.audioWorklet.addModule('/denoise-worklet.js');

  // Fetch WASM in the main thread (fetch is unavailable in AudioWorkletGlobalScope)
  // and transfer the ArrayBuffer to the worklet so it can instantiate the module.
  const wasmBinary = await fetch('/rnnoise.wasm').then((r) => r.arrayBuffer());

  let sourceNode = ctx.createMediaStreamSource(new MediaStream([rawAudioTrack]));
  const workletNode = new AudioWorkletNode(ctx, 'denoise-processor');
  const destNode = ctx.createMediaStreamDestination();

  workletNode.port.postMessage({ type: 'init', wasmBinary }, [wasmBinary]);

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
