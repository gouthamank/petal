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
import { rootTabs } from '#app/lib/prefs';
import { AuthLayout } from './features/auth/AuthLayout';
import { ForgotPasswordPage } from './features/auth/ForgotPasswordPage';
import { ResetPasswordPage } from './features/auth/ResetPasswordPage';
import { SignInPage } from './features/auth/SignInPage';
import { SignUpPage } from './features/auth/SignUpPage';
import { VerifyEmailPage } from './features/auth/VerifyEmailPage';
import { HomePage } from './features/home/HomePage';
import { DmPage } from './features/dms/DmPage';
import { DmCallPage } from './features/dms/DmCallPage';
import { InvitePage } from './features/invite/InvitePage';
import { ChannelPage } from './features/servers/ChannelPage';
import { ServerIndexPage } from './features/servers/ServerIndexPage';
import { ServerLayout } from './features/servers/ServerLayout';
import { AppLayout } from './features/shell/AppLayout';
import { RouteError } from './features/shell/Unreachable';
import { meQuery } from './lib/queries';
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
        notice: z.enum(['password-reset', 'signed-out', 'expired']).optional(),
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
const appRoute = createRoute({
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
});

const homeRoute = createRoute({
    getParentRoute: () => appRoute,
    path: '/',
    validateSearch: z.object({ tab: z.enum(rootTabs).optional() }),
    component: HomePage,
});

const serverRoute = createRoute({
    getParentRoute: () => appRoute,
    path: '/servers/$serverId',
    component: ServerLayout,
});

const serverIndexRoute = createRoute({
    getParentRoute: () => serverRoute,
    path: '/',
    component: ServerIndexPage,
});

const threadSearch = z.object({ thread: z.string().optional() });

const channelRoute = createRoute({
    getParentRoute: () => serverRoute,
    path: '/$channelId',
    validateSearch: threadSearch,
    component: ChannelPage,
});

const dmRoute = createRoute({
    getParentRoute: () => appRoute,
    path: '/dm/$channelId',
    validateSearch: threadSearch,
    component: DmPage,
});

const dmCallRoute = createRoute({
    getParentRoute: () => appRoute,
    path: '/dm/$channelId/call',
    component: DmCallPage,
});

const inviteRoute = createRoute({
    getParentRoute: () => publicRoute,
    path: '/invite/$code',
    component: InvitePage,
});

const settingsRoute = createRoute({
    getParentRoute: () => appRoute,
    path: '/settings',
    validateSearch: z.object({ tab: z.enum(settingsTabs).optional() }),
    beforeLoad: ({ search }) => {
        throw redirect({ to: '/', search: { settings: search.tab ?? 'profile' } });
    },
});

// Dev only: the dynamic import sits in a dead branch in production builds, so the page is never bundled.
const debugRoute = createRoute({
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
        dmCallRoute,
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
        defaultErrorComponent: RouteError,
    });
}

export type AppRouter = ReturnType<typeof createAppRouter>;

declare module '@tanstack/react-router' {
    interface Register {
        router: AppRouter;
    }
}
