import { createContext, useContext, type ReactNode } from 'react';
import { QueryClient } from '@tanstack/react-query';
import type { Platform } from '#app/platform/types';
import { createApi, type Api } from './api';
import { createPetalAuth, type PetalAuth } from './auth';
import { resetSnapshot } from './snapshot';
import { createTokenStore, type TokenStore } from './tokens';

export interface Services {
    platform: Platform;
    tokens: TokenStore;
    api: Api;
    auth: PetalAuth;
    queryClient: QueryClient;
}

export function createServices(
    platform: Platform,
    overrides: Partial<Pick<Services, 'api' | 'auth'>> = {},
): Services {
    const tokens = createTokenStore(platform);
    resetSnapshot();
    return {
        platform,
        tokens,
        api: overrides.api ?? createApi(platform, tokens),
        auth: overrides.auth ?? createPetalAuth(platform, tokens),
        queryClient: new QueryClient({
            defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
        }),
    };
}

const ServicesContext = createContext<Services | null>(null);

export function ServicesProvider({
    services,
    children,
}: {
    services: Services;
    children: ReactNode;
}) {
    return <ServicesContext.Provider value={services}>{children}</ServicesContext.Provider>;
}

export function useServices(): Services {
    const services = useContext(ServicesContext);
    if (!services) throw new Error('useServices must be used inside <ServicesProvider>');
    return services;
}
