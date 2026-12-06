import type { FastifyInstance } from 'fastify';
import { oauthProviders, type PublicConfig } from '@petal/protocol';
import { enabledProviders, type Auth } from '#server/auth';
import type { Env } from '#server/env';
import { AppError } from '#server/errors';
import { sendWebResponse, toWebHeaders } from '#server/http';
import { createHandoffs } from '#server/services/handoffs';
import { handoffFailedPage, handoffPage } from './handoffPage';
import { strings } from '@petal/strings';

export function registerAuthRoutes(http: FastifyInstance, auth: Auth, env: Env): void {
    const handoffs = createHandoffs();

    http.route({
        method: ['GET', 'POST'],
        url: '/api/auth/*',
        async handler(request, reply) {
            const response = await auth.handler(
                new Request(new URL(request.url, env.BETTER_AUTH_URL), {
                    method: request.method,
                    headers: toWebHeaders(request.headers),
                    body: request.method === 'GET' ? undefined : JSON.stringify(request.body ?? {}),
                }),
            );
            // The desktop app redeeming a one-time token tells the handoff page it can stop waiting.
            if (request.url.startsWith('/api/auth/one-time-token/verify') && response.ok) {
                const token = (request.body as { token?: unknown } | undefined)?.token;
                if (typeof token === 'string') handoffs.used(token);
            }
            await sendWebResponse(reply, response);
        },
    });

    http.get('/api/config', async (): Promise<PublicConfig> => ({
        providers: enabledProviders(env),
        appUrl: env.APP_URL,
    }));

    // The system browser holds the OAuth cookies; the app gets a short-lived one-time token via deep link.
    http.get<{ Params: { provider: string } }>(
        '/api/desktop/oauth/:provider',
        async (request, reply) => {
            const provider = oauthProviders.find((p) => p === request.params.provider);
            if (!provider || !enabledProviders(env).includes(provider)) {
                throw new AppError('NOT_FOUND', strings.errors.unknownProvider);
            }
            const response = await auth.api.signInSocial({
                body: {
                    provider,
                    callbackURL: `${env.BETTER_AUTH_URL}/api/desktop/oauth/complete`,
                },
                headers: toWebHeaders(request.headers),
                asResponse: true,
            });
            const { url } = (await response.clone().json()) as { url: string };
            const cookies = response.headers.getSetCookie();
            if (cookies.length) reply.header('set-cookie', cookies);
            return reply.redirect(url);
        },
    );

    // Where the verification link lands for an account made in the desktop app; the browser is signed in
    // by then (autoSignInAfterVerification), and hands that session to the app on request.
    http.get<{ Querystring: { error?: string } }>(
        '/api/desktop/verified',
        async (request, reply) => {
            const session = request.query.error
                ? null
                : await auth.api.getSession({ headers: toWebHeaders(request.headers) });
            reply.type('text/html; charset=utf-8').header('cache-control', 'no-store');
            if (!session) return handoffFailedPage(env.APP_URL);
            return handoffPage(handoffs.create(), env.APP_URL);
        },
    );

    // A fresh one-time token on every request, so a slow answer to the browser's prompt never meets
    // an expired one.
    http.get<{ Querystring: { h?: string } }>('/api/desktop/open', async (request, reply) => {
        const handoff = request.query.h ?? '';
        const result = await auth.api
            .generateOneTimeToken({ headers: toWebHeaders(request.headers) })
            .catch(() => null);
        if (!result || !handoffs.issued(handoff, result.token)) {
            return reply.type('text/html; charset=utf-8').send(handoffFailedPage(env.APP_URL));
        }
        return reply.redirect(
            `${env.DESKTOP_SCHEME}://auth/callback?ott=${encodeURIComponent(result.token)}`,
        );
    });

    http.get<{ Params: { id: string } }>('/api/desktop/handoff/:id', async (request, reply) => {
        reply.header('cache-control', 'no-store');
        return { done: handoffs.done(request.params.id) === true };
    });

    http.get('/api/desktop/oauth/complete', async (request, reply) => {
        const { token } = await auth.api.generateOneTimeToken({
            headers: toWebHeaders(request.headers),
        });
        return reply.redirect(
            `${env.DESKTOP_SCHEME}://auth/callback?ott=${encodeURIComponent(token)}`,
        );
    });
}
