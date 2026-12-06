import type { FastifyInstance } from 'fastify';
import {
    USERNAME_CHANGE_COOLDOWN_HOURS,
    updateMeInput,
    updatePrivacyInput,
    usernameSchema,
    type Me,
    type UsernameAvailability,
} from '@petal/protocol';
import { strings } from '@petal/strings';
import type { Auth, AuthUser } from '#server/auth';
import { AppError } from '#server/errors';
import { parseBody, requireUser, toWebHeaders } from '#server/http';
import type { Limiter } from '#server/services/limits';
import type { PresenceService } from '#server/services/presence';
import type { Usernames } from '#server/services/users';
import { INLINE_TYPES, type Storage } from '#server/services/storage';
import { deleteStoredFile, FILES_PREFIX, storeImageUpload } from './uploads';

export function registerMeRoutes(
    http: FastifyInstance,
    auth: Auth,
    storage: Storage,
    presence: PresenceService,
    usernames: Usernames,
    onProfileChanged: (userId: string) => Promise<void>,
    limits: Limiter,
): void {
    const toMe = async (user: AuthUser): Promise<Me> => {
        const [{ status, text }, privacy] = await Promise.all([
            presence.chosenFor(user.id),
            usernames.privacyOf(user.id),
        ]);
        return {
            id: user.id,
            name: user.name,
            username: user.username ?? '',
            email: user.email,
            image: user.image ?? null,
            emailVerified: user.emailVerified,
            status,
            statusText: text,
            privacy,
        };
    };

    http.get('/api/me', async (request) => toMe(await requireUser(auth, request)));

    http.get<{ Params: { name: string } }>('/api/usernames/:name', async (request) => {
        const parsed = usernameSchema.safeParse(request.params.name);
        const user = await auth.api.getSession({ headers: toWebHeaders(request.headers) });
        const available = parsed.success && !(await usernames.taken(parsed.data, user?.user.id));
        return { available } satisfies UsernameAvailability;
    });

    http.patch('/api/me/privacy', async (request) => {
        const user = await requireUser(auth, request);
        const before = await usernames.privacyOf(user.id);
        const after = await usernames.updatePrivacy(
            user.id,
            parseBody(updatePrivacyInput, request.body),
        );
        // Friends' Home screens decide whether to show this person's calls from their Friend record.
        if (before.activityPolicy !== after.activityPolicy) await onProfileChanged(user.id);
        return toMe(user);
    });

    http.patch('/api/me', async (request) => {
        const user = await requireUser(auth, request);
        const { name, username } = parseBody(updateMeInput, request.body);
        const renaming = username !== undefined && username !== user.username;
        if (renaming) {
            const last = user.usernameChangedAt ? new Date(user.usernameChangedAt).getTime() : 0;
            if (Date.now() - last < USERNAME_CHANGE_COOLDOWN_HOURS * 3_600_000) {
                throw new AppError('CONFLICT', strings.auth.username.cooldown);
            }
            if (await usernames.taken(username, user.id)) {
                throw new AppError('CONFLICT', strings.auth.username.taken);
            }
            await usernames.rename(user.id, username);
        }
        if (name !== undefined) {
            await auth.api.updateUser({ headers: toWebHeaders(request.headers), body: { name } });
        }
        await onProfileChanged(user.id);
        return toMe({
            ...user,
            ...(name !== undefined && { name }),
            ...(renaming && { username, usernameChangedAt: new Date() }),
        });
    });

    http.post('/api/me/avatar', async (request) => {
        const user = await requireUser(auth, request);
        if (!limits.take(user.id, 'upload'))
            throw new AppError('RATE_LIMITED', strings.errors.slowDown);
        const image = await storeImageUpload(request, storage, `avatars/${user.id}`);
        await auth.api.updateUser({ headers: toWebHeaders(request.headers), body: { image } });
        await deleteStoredFile(storage, user.image);
        await onProfileChanged(user.id);
        return toMe({ ...user, image });
    });

    type FileRoute = { Params: { '*': string }; Querystring: { download?: string } };
    http.get<FileRoute>(`${FILES_PREFIX}*`, async (request, reply) => {
        const file = await storage.get(request.params['*']).catch(() => null);
        if (!file) throw new AppError('NOT_FOUND', strings.errors.files.notFound);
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
