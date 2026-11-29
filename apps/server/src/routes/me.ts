import type { FastifyInstance } from 'fastify';
import { updateMeInput, type Me } from '@petal/protocol';
import type { Auth, AuthUser } from '#server/auth';
import { AppError } from '#server/errors';
import { parseBody, requireUser, toWebHeaders } from '#server/http';
import type { PresenceService } from '#server/services/presence';
import { INLINE_TYPES, type Storage } from '#server/services/storage';
import { deleteStoredFile, FILES_PREFIX, storeImageUpload } from './uploads';

export function registerMeRoutes(
    http: FastifyInstance,
    auth: Auth,
    storage: Storage,
    presence: PresenceService,
    onProfileChanged: (userId: string) => Promise<void>,
): void {
    const toMe = async (user: AuthUser): Promise<Me> => {
        const { status, text } = await presence.chosenFor(user.id);
        return {
            id: user.id,
            name: user.name,
            email: user.email,
            image: user.image ?? null,
            emailVerified: user.emailVerified,
            status,
            statusText: text,
        };
    };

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

    type FileRoute = { Params: { '*': string }; Querystring: { download?: string } };
    http.get<FileRoute>(`${FILES_PREFIX}*`, async (request, reply) => {
        const file = await storage.get(request.params['*']).catch(() => null);
        if (!file) throw new AppError('NOT_FOUND', 'File not found');
        const name = request.params['*'].split('/').pop()!;
        return reply
            .header('content-type', file.contentType)
            .header('content-length', file.size)
            .header('x-content-type-options', 'nosniff')
            .header(
                'content-disposition',
                `${INLINE_TYPES.has(file.contentType) && request.query.download === undefined ? 'inline' : 'attachment'}; filename="${encodeURIComponent(name)}"`,
            )
            .header('cache-control', 'public, max-age=31536000, immutable')
            .send(file.stream);
    });
}
