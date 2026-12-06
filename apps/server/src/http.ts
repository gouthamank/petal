import type { IncomingHttpHeaders } from 'node:http';
import type { z } from 'zod';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Auth, AuthUser } from './auth';
import { AppError } from './errors';
import { strings } from '@petal/strings';

export function toWebHeaders(source: IncomingHttpHeaders): Headers {
    const headers = new Headers();
    for (const [key, value] of Object.entries(source)) {
        if (value === undefined) continue;
        for (const v of Array.isArray(value) ? value : [value]) headers.append(key, v);
    }
    return headers;
}

export async function sendWebResponse(reply: FastifyReply, response: Response): Promise<void> {
    reply.status(response.status);
    response.headers.forEach((value, key) => {
        if (key !== 'set-cookie') reply.header(key, value);
    });
    const cookies = response.headers.getSetCookie();
    if (cookies.length) reply.header('set-cookie', cookies);
    reply.send(response.body ? Buffer.from(await response.arrayBuffer()) : null);
}

export async function requireUser(auth: Auth, request: FastifyRequest): Promise<AuthUser> {
    const session = await auth.api.getSession({ headers: toWebHeaders(request.headers) });
    if (!session) throw new AppError('UNAUTHORIZED', strings.errors.signInRequired);
    return session.user;
}

export function parseBody<S extends z.ZodType>(schema: S, body: unknown): z.output<S> {
    const parsed = schema.safeParse(body ?? {});
    if (!parsed.success) throw new AppError('BAD_REQUEST', parsed.error.issues[0]!.message);
    return parsed.data;
}
