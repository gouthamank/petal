import { createReadStream } from 'node:fs';
import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, extname, join, normalize, sep } from 'node:path';
import type { Readable } from 'node:stream';

export interface StoredFile {
    stream: Readable;
    contentType: string;
    size: number;
}

export interface Storage {
    put(key: string, data: Buffer): Promise<void>;
    get(key: string): Promise<StoredFile | null>;
    delete(key: string): Promise<void>;
}

export const FILES_PREFIX = '/api/files/';

const contentTypes: Record<string, string> = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.pdf': 'application/pdf',
    '.txt': 'text/plain; charset=utf-8',
    '.md': 'text/plain; charset=utf-8',
    '.json': 'application/json',
    '.mp3': 'audio/mpeg',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.zip': 'application/zip',
};

export const INLINE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

export const extensionFor = (mime: string) =>
    Object.entries(contentTypes).find(([, type]) => type === mime)?.[0] ?? '';

export function safeFileName(name: string): string {
    const base = name.split(/[\\/]/).pop() ?? 'file';
    const cleaned = base
        .replace(/[^\w.\- ]+/g, '_')
        .replace(/^\.+/, '')
        .trim()
        .slice(0, 100);
    return cleaned || 'file';
}

export function createLocalStorage(root: string): Storage {
    const pathFor = (key: string) => {
        const path = normalize(join(root, key));
        if (!path.startsWith(root + sep)) throw new Error(`Invalid storage key: ${key}`);
        return path;
    };

    return {
        async put(key, data) {
            const path = pathFor(key);
            await mkdir(dirname(path), { recursive: true });
            await writeFile(path, data);
        },
        async get(key) {
            const path = pathFor(key);
            const info = await stat(path).catch(() => null);
            if (!info?.isFile()) return null;
            return {
                stream: createReadStream(path),
                contentType:
                    contentTypes[extname(path).toLowerCase()] ?? 'application/octet-stream',
                size: info.size,
            };
        },
        async delete(key) {
            await rm(pathFor(key), { force: true });
        },
    };
}
