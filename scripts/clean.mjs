import { globSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Build output and caches only: node_modules, .env files, uploads and Docker data are left alone.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const patterns = [
    'apps/*/dist',
    'packages/*/dist',
    'apps/desktop/out',
    'apps/desktop/release',
    'apps/desktop/native/screen-audio/build',
    'apps/desktop/resources/*.node',
    'packages/app/public/denoise-worklet.js',
    'packages/app/public/screen-audio-worklet.js',
    '**/.turbo',
    '**/*.tsbuildinfo',
    '**/test-results',
    '**/playwright-report',
];

const found = globSync(patterns, { cwd: root, exclude: (path) => path.includes('node_modules') });
for (const path of found) {
    rmSync(resolve(root, path), { recursive: true, force: true });
    console.log(`removed ${path}`);
}
if (!found.length) console.log('nothing to clean');
