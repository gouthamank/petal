import { app } from 'electron';
import { join } from 'node:path';

// Built main lives in out/main, two levels below the desktop package.
const devRoot = () => join(__dirname, '../..');

export const resource = (name: string) =>
    app.isPackaged ? join(process.resourcesPath, name) : join(devRoot(), 'resources', name);

export const devIcon = () => join(devRoot(), 'build/icon.png');
