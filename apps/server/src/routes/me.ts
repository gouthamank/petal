import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { AVATAR_MAX_BYTES, AVATAR_TYPES, updateMeInput, type Me } from '@petal/protocol';
import type { Auth, AuthUser } from '../auth';
import { AppError } from '../errors';
import { requireUser, toWebHeaders } from '../http';
import { extensionFor, type Storage } from '../services/storage';

const FILES_PREFIX = '/api/files/';

const toMe = (user: AuthUser): Me => ({
    id: user.id,
    name: user.name,
    email: user.email,
    image: user.image ?? null,
    emailVerified: user.emailVerified,
});

export function registerMeRoutes(http: FastifyInstance, auth: Auth, storage: Storage): void {
    http.get('/api/me', async (request) => toMe(await requireUser(auth, request)));

    http.patch('/api/me', async (request) => {
        const user = await requireUser(auth, request);
        const parsed = updateMeInput.safeParse(request.body);
        if (!parsed.success) throw new AppError('BAD_REQUEST', parsed.error.issues[0]!.message);
        await auth.api.updateUser({ headers: toWebHeaders(request.headers), body: parsed.data });
        return toMe({ ...user, ...parsed.data });
    });

    http.post('/api/me/avatar', async (request) => {
        const user = await requireUser(auth, request);
        const file = await request.file({ limits: { fileSize: AVATAR_MAX_BYTES, files: 1 } });
        if (!file) throw new AppError('BAD_REQUEST', 'No file uploaded');
        if (!(AVATAR_TYPES as readonly string[]).includes(file.mimetype)) {
            throw new AppError('BAD_REQUEST', 'Avatar must be PNG, JPEG, WebP or GIF');
        }
        const data = await file.toBuffer().catch(() => {
            throw new AppError('BAD_REQUEST', 'Avatar must be 2 MB or smaller');
        });

        const key = `avatars/${user.id}/${randomUUID()}${extensionFor(file.mimetype)}`;
        await storage.put(key, data);
        const image = `${FILES_PREFIX}${key}`;
        await auth.api.updateUser({ headers: toWebHeaders(request.headers), body: { image } });
        if (user.image?.startsWith(FILES_PREFIX)) {
            await storage.delete(user.image.slice(FILES_PREFIX.length));
        }
        return toMe({ ...user, image });
    });

    http.get<{ Params: { '*': string } }>(`${FILES_PREFIX}*`, async (request, reply) => {
        const file = await storage.get(request.params['*']).catch(() => null);
        if (!file) throw new AppError('NOT_FOUND', 'File not found');
        return reply
            .header('content-type', file.contentType)
            .header('content-length', file.size)
            .header('cache-control', 'public, max-age=31536000, immutable')
            .send(file.stream);
    });
}
