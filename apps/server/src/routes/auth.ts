import type { FastifyInstance } from 'fastify';
import { oauthProviders, type PublicConfig } from '@petal/protocol';
import { enabledProviders, type Auth } from '#server/auth';
import type { Env } from '#server/env';
import { AppError } from '#server/errors';
import { sendWebResponse, toWebHeaders } from '#server/http';

export function registerAuthRoutes(http: FastifyInstance, auth: Auth, env: Env): void {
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
                throw new AppError('NOT_FOUND', 'Unknown provider');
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

    http.get('/api/desktop/oauth/complete', async (request, reply) => {
        const { token } = await auth.api.generateOneTimeToken({
            headers: toWebHeaders(request.headers),
        });
        return reply.redirect(
            `${env.DESKTOP_SCHEME}://auth/callback?ott=${encodeURIComponent(token)}`,
        );
    });
}
