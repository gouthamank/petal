import type { FastifyInstance } from 'fastify';
import { updateMeInput, type Me } from '@petal/protocol';
import type { Auth, AuthUser } from '../auth';
import { AppError } from '../errors';
import { parseBody, requireUser, toWebHeaders } from '../http';
import type { Storage } from '../services/storage';
import { deleteStoredFile, FILES_PREFIX, storeImageUpload } from './uploads';

const toMe = (user: AuthUser): Me => ({
    id: user.id,
    name: user.name,
    email: user.email,
    image: user.image ?? null,
    emailVerified: user.emailVerified,
});

export function registerMeRoutes(
    http: FastifyInstance,
    auth: Auth,
    storage: Storage,
    onProfileChanged: (userId: string) => Promise<void>,
): void {
    http.get('/api/me', async (request) => toMe(await requireUser(auth, request)));

    http.patch('/api/me', async (request) => {
        const user = await requireUser(auth, request);
        const body = parseBody(updateMeInput, request.body);
        await auth.api.updateUser({ headers: toWebHeaders(request.headers), body });
        await onProfileChanged(user.id);
        return toMe({ ...user, ...body });
    });

    http.post('/api/me/avatar', async (request) => {
        const user = await requireUser(auth, request);
        const image = await storeImageUpload(request, storage, `avatars/${user.id}`);
        await auth.api.updateUser({ headers: toWebHeaders(request.headers), body: { image } });
        await deleteStoredFile(storage, user.image);
        await onProfileChanged(user.id);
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
