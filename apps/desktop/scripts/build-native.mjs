import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Only macOS has a native screen audio module so far; elsewhere this is a no-op.
if (process.platform !== 'darwin') process.exit(0);

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const addon = resolve(root, 'native/screen-audio');
const gyp = createRequire(import.meta.url).resolve('node-gyp/bin/node-gyp.js');
const scratch = mkdtempSync(join(tmpdir(), 'petal-native-'));

// One universal binary, so the arm64 and x64 packages both ship an addon they can load.
// Node-API is ABI-stable, so a build against Node's headers loads in Electron too.
const slices = ['arm64', 'x64'].map((arch) => {
    execFileSync(process.execPath, [gyp, 'rebuild', `--arch=${arch}`, '--silent'], {
        cwd: addon,
        stdio: 'inherit',
    });
    const slice = join(scratch, `${arch}.node`);
    copyFileSync(resolve(addon, 'build/Release/screen_audio.node'), slice);
    return slice;
});
mkdirSync(resolve(root, 'resources'), { recursive: true });
execFileSync('lipo', [
    '-create',
    ...slices,
    '-output',
    resolve(root, 'resources/screen-audio.node'),
]);
rmSync(scratch, { recursive: true, force: true });
