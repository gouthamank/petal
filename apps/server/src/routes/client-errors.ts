import type { FastifyInstance } from 'fastify';
import { clientErrorInput } from '@petal/protocol';
import type { Auth } from '#server/auth';
import { AppError } from '#server/errors';
import { parseBody, toWebHeaders } from '#server/http';
import type { Limiter } from '#server/services/limits';
import { strings } from '@petal/strings';

// Signed-in or not, so a crash on the sign-in screen still arrives.
export function registerClientErrorRoutes(
    http: FastifyInstance,
    { auth, limits }: { auth: Auth; limits: Limiter },
) {
    http.post('/api/client-errors', async (request, reply) => {
        const session = await auth.api
            .getSession({ headers: toWebHeaders(request.headers) })
            .catch(() => null);
        const userId = session?.user.id ?? null;
        if (!limits.take(userId ?? `ip:${request.ip}`, 'report'))
            throw new AppError('RATE_LIMITED', strings.errors.slowDown);
        const clientError = parseBody(clientErrorInput, request.body);
        request.log.warn({ clientError, userId }, 'client error');
        return reply.status(204).send();
    });
}
