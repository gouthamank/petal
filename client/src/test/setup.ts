import '@testing-library/react';

// Minimal browser API stubs that jsdom doesn't provide
if (!window.MediaStream) {
  class FakeMediaStream {
    private _tracks: MediaStreamTrack[];
    constructor(tracks: MediaStreamTrack[] = []) {
      this._tracks = tracks;
    }
    getTracks() {
      return this._tracks;
    }
    getAudioTracks() {
      return this._tracks.filter((t) => t.kind === 'audio');
    }
    getVideoTracks() {
      return this._tracks.filter((t) => t.kind === 'video');
    }
    addTrack(t: MediaStreamTrack) {
      this._tracks.push(t);
    }
  }
  window.MediaStream = FakeMediaStream as unknown as typeof MediaStream;
}
