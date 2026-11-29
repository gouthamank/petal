import { createReadStream } from 'node:fs';
import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { Readable } from 'node:stream';
import {
    DeleteObjectCommand,
    GetObjectCommand,
    NoSuchKey,
    PutObjectCommand,
    S3Client,
} from '@aws-sdk/client-s3';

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

const typeFor = (key: string) =>
    contentTypes[extname(key).toLowerCase()] ?? 'application/octet-stream';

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
                contentType: typeFor(path),
                size: info.size,
            };
        },
        async delete(key) {
            await rm(pathFor(key), { force: true });
        },
    };
}

export interface S3Options {
    bucket: string;
    region: string;
    endpoint?: string;
    accessKeyId?: string;
    secretAccessKey?: string;
    forcePathStyle: boolean;
    prefix: string;
}

export function createS3Storage(options: S3Options): Storage {
    const client = new S3Client({
        region: options.region,
        endpoint: options.endpoint,
        forcePathStyle: options.forcePathStyle,
        credentials:
            options.accessKeyId && options.secretAccessKey
                ? { accessKeyId: options.accessKeyId, secretAccessKey: options.secretAccessKey }
                : undefined,
    });
    const keyFor = (key: string) => {
        if (key.split('/').includes('..')) throw new Error(`Invalid storage key: ${key}`);
        return `${options.prefix}${key}`;
    };

    return {
        async put(key, data) {
            await client.send(
                new PutObjectCommand({
                    Bucket: options.bucket,
                    Key: keyFor(key),
                    Body: data,
                    ContentType: typeFor(key),
                }),
            );
        },
        async get(key) {
            try {
                const res = await client.send(
                    new GetObjectCommand({ Bucket: options.bucket, Key: keyFor(key) }),
                );
                if (!(res.Body instanceof Readable)) return null;
                return {
                    stream: res.Body,
                    contentType: typeFor(key),
                    size: res.ContentLength ?? 0,
                };
            } catch (err) {
                if (err instanceof NoSuchKey) return null;
                throw err;
            }
        },
        async delete(key) {
            await client.send(
                new DeleteObjectCommand({ Bucket: options.bucket, Key: keyFor(key) }),
            );
        },
    };
}
