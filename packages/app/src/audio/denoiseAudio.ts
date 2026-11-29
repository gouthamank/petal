export interface DenoisedStream {
    processedTrack: MediaStreamTrack;
    replaceSource(newRawTrack: MediaStreamTrack): void;
    cleanup(): void;
}

export async function createDenoisedStream(
    rawAudioTrack: MediaStreamTrack,
): Promise<DenoisedStream> {
    const ctx = new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' });
    // BASE_URL so it also resolves under file://.
    await ctx.audioWorklet.addModule(`${import.meta.env.BASE_URL}denoise-worklet.js`);

    let sourceNode = ctx.createMediaStreamSource(new MediaStream([rawAudioTrack]));
    const workletNode = new AudioWorkletNode(ctx, 'denoise-processor');
    const destNode = ctx.createMediaStreamDestination();

    sourceNode.connect(workletNode).connect(destNode);

    return {
        // Destination streams always have exactly one track.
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
