import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';

// macOS takes the menu bar title from the running bundle, so dev renames the local Electron.app.
if (process.platform === 'darwin') {
    const require = createRequire(import.meta.url);
    const plist = join(
        dirname(require.resolve('electron')),
        'dist/Electron.app/Contents/Info.plist',
    );
    if (existsSync(plist)) {
        for (const key of ['CFBundleName', 'CFBundleDisplayName']) {
            execFileSync('/usr/libexec/PlistBuddy', ['-c', `Set :${key} Petal`, plist]);
        }
    }
}
