import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { bearer, oneTimeToken } from 'better-auth/plugins';
import type { OAuthProvider } from '@petal/protocol';
import type { Db } from './db';
import { schema } from './db';
import type { Env } from './env';
import { actionMail, type Mailer } from './services/mailer';

export function enabledProviders(env: Env): OAuthProvider[] {
    const providers: OAuthProvider[] = [];
    if (env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET) providers.push('github');
    if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) providers.push('google');
    return providers;
}

export function createAuth(env: Env, db: Db, mailer: Mailer) {
    return betterAuth({
        secret: env.BETTER_AUTH_SECRET,
        baseURL: env.BETTER_AUTH_URL,
        trustedOrigins: [...env.CORS_ORIGINS, env.APP_URL, `${env.DESKTOP_SCHEME}://`],
        database: drizzleAdapter(db, { provider: 'pg', schema }),
        emailAndPassword: {
            enabled: true,
            requireEmailVerification: true,
            minPasswordLength: 8,
            revokeSessionsOnPasswordReset: true,
            sendResetPassword: async ({ user, url }) => {
                await mailer.send(
                    actionMail(
                        user.email,
                        'Reset your Petal password',
                        'Someone asked to reset the password for your Petal account. If it was not you, ignore this email.',
                        'Choose a new password',
                        url,
                    ),
                );
            },
        },
        emailVerification: {
            sendOnSignUp: true,
            autoSignInAfterVerification: true,
            sendVerificationEmail: async ({ user, url }) => {
                await mailer.send(
                    actionMail(
                        user.email,
                        'Verify your Petal email',
                        `Welcome to Petal, ${user.name}.`,
                        'Verify email',
                        url,
                    ),
                );
            },
        },
        socialProviders: {
            ...(env.GITHUB_CLIENT_ID &&
                env.GITHUB_CLIENT_SECRET && {
                    github: {
                        clientId: env.GITHUB_CLIENT_ID,
                        clientSecret: env.GITHUB_CLIENT_SECRET,
                    },
                }),
            ...(env.GOOGLE_CLIENT_ID &&
                env.GOOGLE_CLIENT_SECRET && {
                    google: {
                        clientId: env.GOOGLE_CLIENT_ID,
                        clientSecret: env.GOOGLE_CLIENT_SECRET,
                    },
                }),
        },
        plugins: [bearer(), oneTimeToken({ disableClientRequest: true, expiresIn: 2 })],
    });
}

export type Auth = ReturnType<typeof createAuth>;
export type AuthUser = Auth['$Infer']['Session']['user'];
