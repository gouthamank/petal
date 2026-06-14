import esbuild from 'esbuild';
import { mkdirSync } from 'fs';

mkdirSync('public', { recursive: true });

await esbuild.build({
  entryPoints: ['src/audio/denoise-worklet.js'],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  outfile: 'public/denoise-worklet.js',
  loader: { '.wasm': 'binary' },
});
