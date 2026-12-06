import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { bearer, oneTimeToken } from 'better-auth/plugins';
import { AUTH_ERROR_CODES, usernameSchema, type OAuthProvider } from '@petal/protocol';
import { strings } from '@petal/strings';
import type { Db } from './db';
import { schema } from './db';
import type { Env } from './env';
import { actionMail, type Mailer } from './services/mailer';
import { createUsernames } from './services/users';

const mail = strings.email;

export function enabledProviders(env: Env): OAuthProvider[] {
    const providers: OAuthProvider[] = [];
    if (env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET) providers.push('github');
    if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) providers.push('google');
    return providers;
}

export function createAuth(env: Env, db: Db, mailer: Mailer) {
    const usernames = createUsernames(db);
    const auth = betterAuth({
        secret: env.BETTER_AUTH_SECRET,
        baseURL: env.BETTER_AUTH_URL,
        trustedOrigins: [...env.CORS_ORIGINS, env.APP_URL, `${env.DESKTOP_SCHEME}://`],
        database: drizzleAdapter(db, { provider: 'pg', schema }),
        // Per address; set explicitly so development behaves like production.
        rateLimit: {
            enabled: env.RATE_LIMITS === 'on',
            window: 60,
            max: 100,
            customRules: {
                '/sign-in/*': { window: 60, max: 10 },
                '/sign-up/*': { window: 600, max: 10 },
                '/request-password-reset': { window: 600, max: 5 },
                '/send-verification-email': { window: 600, max: 5 },
            },
        },
        emailAndPassword: {
            enabled: true,
            requireEmailVerification: true,
            minPasswordLength: 8,
            revokeSessionsOnPasswordReset: true,
            // Sign-up answers the same for taken emails (no enumeration); only the inbox owner hears about it.
            onExistingUserSignUp: async ({ user }) => {
                if (!user.emailVerified) {
                    await auth.api.sendVerificationEmail({
                        body: { email: user.email, callbackURL: env.APP_URL },
                    });
                    return;
                }
                await mailer.send(
                    actionMail(
                        user.email,
                        mail.existingAccount.subject,
                        mail.existingAccount.intro,
                        mail.existingAccount.action,
                        `${env.APP_URL}/sign-in`,
                    ),
                );
            },
            sendResetPassword: async ({ user, url }) => {
                await mailer.send(
                    actionMail(
                        user.email,
                        mail.reset.subject,
                        mail.reset.intro,
                        mail.reset.action,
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
                        mail.verify.subject,
                        mail.verify.intro(user.name),
                        mail.verify.action,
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
        user: {
            additionalFields: {
                username: { type: 'string', required: false, input: true },
                usernameChangedAt: { type: 'date', required: false, input: false },
            },
        },
        databaseHooks: {
            user: {
                create: {
                    // Email sign-up sends a chosen username; OAuth sign-ups get one generated.
                    before: async (data) => {
                        const requested = (data as { username?: unknown }).username;
                        if (typeof requested !== 'string' || !requested.trim()) {
                            return {
                                data: {
                                    ...data,
                                    username: await usernames.generate(
                                        data.name || data.email.split('@')[0]!,
                                    ),
                                },
                            };
                        }
                        const parsed = usernameSchema.safeParse(requested);
                        if (!parsed.success) {
                            throw new APIError('BAD_REQUEST', {
                                message: parsed.error.issues[0]!.message,
                                code: AUTH_ERROR_CODES.invalidUsername,
                            });
                        }
                        if (await usernames.taken(parsed.data)) {
                            throw new APIError('BAD_REQUEST', {
                                message: strings.auth.username.taken,
                                code: AUTH_ERROR_CODES.usernameTaken,
                            });
                        }
                        return { data: { ...data, username: parsed.data } };
                    },
                },
            },
        },
        plugins: [bearer(), oneTimeToken({ disableClientRequest: true, expiresIn: 2 })],
    });
    return auth;
}

export type Auth = ReturnType<typeof createAuth>;
export type AuthUser = Auth['$Infer']['Session']['user'];
