import { randomUUID } from 'node:crypto';
import type { FastifyRequest } from 'fastify';
import { AVATAR_MAX_BYTES, AVATAR_TYPES } from '@petal/protocol';
import { AppError } from '#server/errors';
import { extensionFor, FILES_PREFIX, type Storage } from '#server/services/storage';

export { FILES_PREFIX };

export async function storeImageUpload(request: FastifyRequest, storage: Storage, folder: string) {
    const file = await request.file({ limits: { fileSize: AVATAR_MAX_BYTES, files: 1 } });
    if (!file) throw new AppError('BAD_REQUEST', 'No file uploaded');
    if (!(AVATAR_TYPES as readonly string[]).includes(file.mimetype)) {
        throw new AppError('BAD_REQUEST', 'Image must be PNG, JPEG, WebP or GIF');
    }
    const data = await file.toBuffer().catch(() => {
        throw new AppError('BAD_REQUEST', 'Image must be 2 MB or smaller');
    });
    const key = `${folder}/${randomUUID()}${extensionFor(file.mimetype)}`;
    await storage.put(key, data);
    return `${FILES_PREFIX}${key}`;
}

export async function deleteStoredFile(storage: Storage, url: string | null | undefined) {
    if (url?.startsWith(FILES_PREFIX)) await storage.delete(url.slice(FILES_PREFIX.length));
}
