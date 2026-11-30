import {
    createBrowserHistory,
    createHashHistory,
    createRootRouteWithContext,
    createRoute,
    createRouter,
    lazyRouteComponent,
    Outlet,
    redirect,
    type RouterHistory,
} from '@tanstack/react-router';
import { z } from 'zod';
import { AuthLayout } from './features/auth/AuthLayout';
import { ForgotPasswordPage } from './features/auth/ForgotPasswordPage';
import { ResetPasswordPage } from './features/auth/ResetPasswordPage';
import { SignInPage } from './features/auth/SignInPage';
import { SignUpPage } from './features/auth/SignUpPage';
import { VerifyEmailPage } from './features/auth/VerifyEmailPage';
import { HomePage } from './features/home/HomePage';
import { DmPage } from './features/dms/DmPage';
import { InvitePage } from './features/invite/InvitePage';
import { ChannelPage } from './features/servers/ChannelPage';
import { ServerIndexPage } from './features/servers/ServerIndexPage';
import { ServerLayout } from './features/servers/ServerLayout';
import { AppLayout } from './features/shell/AppLayout';
import { dmsQuery } from './lib/dms';
import { meQuery, serverQuery, serversQuery } from './lib/queries';
import type { Services } from './lib/services';

const rootRoute = createRootRouteWithContext<Services>()({ component: Outlet });

const guestRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: 'guest',
    component: AuthLayout,
    beforeLoad: async ({ context, search }) => {
        if (await context.queryClient.ensureQueryData(meQuery(context.api))) {
            const target = (search as { redirect?: string }).redirect;
            throw redirect({ to: target?.startsWith('/') ? target : '/' });
        }
    },
});

export const signInRoute = createRoute({
    getParentRoute: () => guestRoute,
    path: '/sign-in',
    validateSearch: z.object({
        notice: z.enum(['password-reset', 'signed-out']).optional(),
        error: z.string().optional(),
        redirect: z.string().optional(),
    }),
    component: SignInPage,
});

const signUpRoute = createRoute({
    getParentRoute: () => guestRoute,
    path: '/sign-up',
    component: SignUpPage,
});

export const verifyEmailRoute = createRoute({
    getParentRoute: () => guestRoute,
    path: '/verify-email',
    validateSearch: z.object({ email: z.string().optional() }),
    component: VerifyEmailPage,
});

const forgotPasswordRoute = createRoute({
    getParentRoute: () => guestRoute,
    path: '/forgot-password',
    component: ForgotPasswordPage,
});

const publicRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: 'public',
    component: AuthLayout,
});

export const resetPasswordRoute = createRoute({
    getParentRoute: () => publicRoute,
    path: '/reset-password',
    validateSearch: z.object({ token: z.string().optional(), error: z.string().optional() }),
    component: ResetPasswordPage,
});

export const settingsTabs = [
    'profile',
    'appearance',
    'voice',
    'notifications',
    'privacy',
    'keys',
    'about',
] as const;
export type SettingsTab = (typeof settingsTabs)[number];

// Settings is a layer over whatever page is open, kept in the search so the page behind stays mounted.
export const appRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: 'app',
    component: AppLayout,
    validateSearch: z.object({ settings: z.enum(settingsTabs).optional() }),
    beforeLoad: async ({ context, location }) => {
        const me = await context.queryClient.ensureQueryData(meQuery(context.api));
        if (!me) {
            throw redirect({
                to: '/sign-in',
                search: location.pathname === '/' ? {} : { redirect: location.href },
            });
        }
    },
    loader: ({ context }) =>
        Promise.all([
            context.queryClient.ensureQueryData(serversQuery(context.api)),
            context.queryClient.ensureQueryData(dmsQuery(context.api)),
        ]),
});

const homeRoute = createRoute({
    getParentRoute: () => appRoute,
    path: '/',
    component: HomePage,
});

export const serverRoute = createRoute({
    getParentRoute: () => appRoute,
    path: '/servers/$serverId',
    component: ServerLayout,
    loader: ({ context, params }) =>
        context.queryClient.ensureQueryData(serverQuery(context.api, params.serverId)),
});

export const serverIndexRoute = createRoute({
    getParentRoute: () => serverRoute,
    path: '/',
    component: ServerIndexPage,
    beforeLoad: async ({ context, params }) => {
        const detail = await context.queryClient.ensureQueryData(
            serverQuery(context.api, params.serverId),
        );
        const first = detail.channels.find((c) => c.type === 'text') ?? detail.channels[0];
        if (first) {
            throw redirect({
                to: '/servers/$serverId/$channelId',
                params: { serverId: params.serverId, channelId: first.id },
                replace: true,
            });
        }
    },
});

const threadSearch = z.object({ thread: z.string().optional() });

export const channelRoute = createRoute({
    getParentRoute: () => serverRoute,
    path: '/$channelId',
    validateSearch: threadSearch,
    component: ChannelPage,
});

export const dmRoute = createRoute({
    getParentRoute: () => appRoute,
    path: '/dm/$channelId',
    validateSearch: threadSearch,
    component: DmPage,
});

export const inviteRoute = createRoute({
    getParentRoute: () => publicRoute,
    path: '/invite/$code',
    component: InvitePage,
});

export const settingsRoute = createRoute({
    getParentRoute: () => appRoute,
    path: '/settings',
    validateSearch: z.object({ tab: z.enum(settingsTabs).optional() }),
    beforeLoad: ({ search }) => {
        throw redirect({ to: '/', search: { settings: search.tab ?? 'profile' } });
    },
});

// Dev only: the dynamic import sits in a dead branch in production builds, so the page is never bundled.
export const debugRoute = createRoute({
    getParentRoute: () => appRoute,
    path: '/debug',
    beforeLoad: () => {
        if (!import.meta.env.DEV) throw redirect({ to: '/' });
    },
    component: import.meta.env.DEV
        ? lazyRouteComponent(() => import('./features/debug/DebugPage'), 'DebugPage')
        : () => null,
});

const routeTree = rootRoute.addChildren([
    guestRoute.addChildren([signInRoute, signUpRoute, verifyEmailRoute, forgotPasswordRoute]),
    publicRoute.addChildren([resetPasswordRoute, inviteRoute]),
    appRoute.addChildren([
        homeRoute,
        settingsRoute,
        debugRoute,
        dmRoute,
        serverRoute.addChildren([serverIndexRoute, channelRoute]),
    ]),
]);

export function createAppRouter(services: Services, history?: RouterHistory) {
    return createRouter({
        routeTree,
        context: services,
        history:
            history ??
            (services.platform.router === 'hash' ? createHashHistory() : createBrowserHistory()),
        defaultPreload: 'intent',
    });
}

export type AppRouter = ReturnType<typeof createAppRouter>;

declare module '@tanstack/react-router' {
    interface Register {
        router: AppRouter;
    }
}
