import esbuild from 'esbuild';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
mkdirSync(resolve(root, 'public'), { recursive: true });

for (const name of ['denoise-worklet', 'screen-audio-worklet']) {
    await esbuild.build({
        entryPoints: [resolve(root, `src/audio/${name}.js`)],
        bundle: true,
        format: 'iife',
        platform: 'browser',
        outfile: resolve(root, `public/${name}.js`),
        loader: { '.wasm': 'binary' },
    });
}
