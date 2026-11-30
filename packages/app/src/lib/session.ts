import type { AnyRouter } from '@tanstack/react-router';
import { meQuery } from './queries';
import type { Services } from './services';
import { resetSnapshot } from './snapshot';

export function refreshMe({ queryClient, api }: Services) {
    return queryClient.fetchQuery({ ...meQuery(api), staleTime: 0 });
}

export async function signOut(
    services: Services,
    router: AnyRouter,
    notice: 'signed-out' | 'expired' = 'signed-out',
) {
    await services.auth.signOut().catch(() => {});
    await services.tokens.clear();
    services.queryClient.clear();
    resetSnapshot();
    await router.navigate({ to: '/sign-in', search: { notice } });
}

export async function handleDeepLink(services: Services, router: AnyRouter, url: string) {
    const link = new URL(url);
    const invite = link.host === 'invite' ? link.pathname.split('/').filter(Boolean)[0] : null;
    if (invite) {
        await router.navigate({ to: '/invite/$code', params: { code: invite } });
        return;
    }
    if (link.host !== 'auth' || link.pathname !== '/callback') return;
    const token = link.searchParams.get('ott');
    const result = token ? await services.auth.oneTimeToken.verify({ token }) : null;
    if (!result || result.error) {
        await router.navigate({ to: '/sign-in', search: { error: 'oauth' } });
        return;
    }
    await refreshMe(services);
    await router.navigate({ to: '/' });
}
