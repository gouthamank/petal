import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { bearer, oneTimeToken } from 'better-auth/plugins';
import type { OAuthProvider } from '@petal/protocol';
import { strings } from '@petal/strings';
import type { Db } from './db';
import { schema } from './db';
import type { Env } from './env';
import { actionMail, type Mailer } from './services/mailer';

const mail = strings.email;

export function enabledProviders(env: Env): OAuthProvider[] {
    const providers: OAuthProvider[] = [];
    if (env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET) providers.push('github');
    if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) providers.push('google');
    return providers;
}

export function createAuth(env: Env, db: Db, mailer: Mailer) {
    const auth = betterAuth({
        secret: env.BETTER_AUTH_SECRET,
        baseURL: env.BETTER_AUTH_URL,
        trustedOrigins: [...env.CORS_ORIGINS, env.APP_URL, `${env.DESKTOP_SCHEME}://`],
        database: drizzleAdapter(db, { provider: 'pg', schema }),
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
        plugins: [bearer(), oneTimeToken({ disableClientRequest: true, expiresIn: 2 })],
    });
    return auth;
}

export type Auth = ReturnType<typeof createAuth>;
export type AuthUser = Auth['$Infer']['Session']['user'];
