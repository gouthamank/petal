import '@testing-library/react';

// Minimal browser API stubs that jsdom doesn't provide
if (!window.MediaStream) {
  window.MediaStream = class {
    constructor(tracks = []) { this._tracks = tracks; }
    getTracks() { return this._tracks; }
    getAudioTracks() { return this._tracks.filter((t) => t.kind === 'audio'); }
    getVideoTracks() { return this._tracks.filter((t) => t.kind === 'video'); }
    addTrack(t) { this._tracks.push(t); }
  };
}
