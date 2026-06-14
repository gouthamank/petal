import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import esbuild from 'esbuild';

const bundleAudioWorklet = {
  name: 'bundle-audio-worklet',
  async buildStart() {
    await esbuild.build({
      entryPoints: ['src/audio/denoise-worklet.js'],
      bundle: true,
      format: 'iife',
      platform: 'browser',
      outfile: 'public/denoise-worklet.js',
      loader: { '.wasm': 'binary' },
    });
  },
};

export default defineConfig({
  plugins: [react(), bundleAudioWorklet],
  server: {
    proxy: {
      '/socket.io': {
        target: 'http://localhost:3000',
        ws: true,
        changeOrigin: true,
      },
    },
  },
});
