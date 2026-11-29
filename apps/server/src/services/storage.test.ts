import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createLocalStorage, createS3Storage, type Storage } from './storage';

const read = async (s: Storage, key: string) => {
    const file = await s.get(key);
    if (!file) return null;
    const chunks: Buffer[] = [];
    for await (const chunk of file.stream) chunks.push(Buffer.from(chunk as Uint8Array));
    return { ...file, body: Buffer.concat(chunks).toString() };
};

function suite(name: string, make: () => Promise<Storage>) {
    describe(name, () => {
        it('stores, serves with a content type, and deletes', async () => {
            const s = await make();
            await s.put('attachments/c1/a/notes.txt', Buffer.from('hello'));
            expect(await read(s, 'attachments/c1/a/notes.txt')).toMatchObject({
                body: 'hello',
                size: 5,
                contentType: 'text/plain; charset=utf-8',
            });
            await s.delete('attachments/c1/a/notes.txt');
            expect(await s.get('attachments/c1/a/notes.txt')).toBeNull();
        });

        it('returns null for missing files and rejects traversal', async () => {
            const s = await make();
            expect(await s.get('nope/missing.png')).toBeNull();
            await expect(s.put('../escape.txt', Buffer.from('x'))).rejects.toThrow(/Invalid/);
        });
    });
}

suite('local storage', async () => createLocalStorage(await mkdtemp(join(tmpdir(), 'petal-'))));

const endpoint = process.env.S3_TEST_ENDPOINT;
if (endpoint) {
    suite('s3 storage', async () =>
        createS3Storage({
            bucket: process.env.S3_TEST_BUCKET ?? 'petal-test',
            region: 'us-east-1',
            endpoint,
            accessKeyId: 'test',
            secretAccessKey: 'test',
            forcePathStyle: true,
            prefix: `run-${Date.now()}/`,
        }),
    );
}
