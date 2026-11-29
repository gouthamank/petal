import { app, safeStorage } from 'electron';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

type Entries = Record<string, string>;

const file = () => join(app.getPath('userData'), 'secure-store.json');
const memory: Entries = {};

async function readEntries(): Promise<Entries> {
    try {
        return JSON.parse(await readFile(file(), 'utf8')) as Entries;
    } catch {
        return {};
    }
}

export async function secureGet(key: string): Promise<string | null> {
    if (!safeStorage.isEncryptionAvailable()) return memory[key] ?? null;
    const value = (await readEntries())[key];
    return value ? safeStorage.decryptString(Buffer.from(value, 'base64')) : null;
}

export async function secureSet(key: string, value: string): Promise<void> {
    if (!safeStorage.isEncryptionAvailable()) {
        memory[key] = value;
        return;
    }
    const entries = await readEntries();
    entries[key] = safeStorage.encryptString(value).toString('base64');
    await writeFile(file(), JSON.stringify(entries), { mode: 0o600 });
}

export async function secureDelete(key: string): Promise<void> {
    delete memory[key];
    const entries = await readEntries();
    if (!(key in entries)) return;
    delete entries[key];
    await writeFile(file(), JSON.stringify(entries), { mode: 0o600 });
}
