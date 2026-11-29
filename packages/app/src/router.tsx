import {
    createBrowserHistory,
    createHashHistory,
    createRootRouteWithContext,
    createRoute,
    createRouter,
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
import { ProfilePage } from './features/settings/ProfilePage';
import { AppLayout } from './features/shell/AppLayout';
import { meQuery } from './lib/queries';
import type { Services } from './lib/services';

const rootRoute = createRootRouteWithContext<Services>()({ component: Outlet });

const guestRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: 'guest',
    component: AuthLayout,
    beforeLoad: async ({ context }) => {
        if (await context.queryClient.ensureQueryData(meQuery(context.api))) {
            throw redirect({ to: '/' });
        }
    },
});

export const signInRoute = createRoute({
    getParentRoute: () => guestRoute,
    path: '/sign-in',
    validateSearch: z.object({
        notice: z.enum(['password-reset', 'signed-out']).optional(),
        error: z.string().optional(),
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

const resetLayoutRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: 'reset',
    component: AuthLayout,
});

export const resetPasswordRoute = createRoute({
    getParentRoute: () => resetLayoutRoute,
    path: '/reset-password',
    validateSearch: z.object({ token: z.string().optional(), error: z.string().optional() }),
    component: ResetPasswordPage,
});

export const appRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: 'app',
    component: AppLayout,
    beforeLoad: async ({ context }) => {
        const me = await context.queryClient.ensureQueryData(meQuery(context.api));
        if (!me) throw redirect({ to: '/sign-in' });
    },
});

const homeRoute = createRoute({
    getParentRoute: () => appRoute,
    path: '/',
    component: HomePage,
});

const profileRoute = createRoute({
    getParentRoute: () => appRoute,
    path: '/settings/profile',
    component: ProfilePage,
});

const routeTree = rootRoute.addChildren([
    guestRoute.addChildren([signInRoute, signUpRoute, verifyEmailRoute, forgotPasswordRoute]),
    resetLayoutRoute.addChildren([resetPasswordRoute]),
    appRoute.addChildren([homeRoute, profileRoute]),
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
