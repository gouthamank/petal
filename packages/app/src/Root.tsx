import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import type { Platform } from './platform/types';
import { createAppRouter, type AppRouter } from './router';
import { applyPrefs } from './lib/prefs';
import { handleDeepLink } from './lib/session';
import { createServices, ServicesProvider, type Services } from './lib/services';
import { watchKeyboard } from '#app/lib/media';
import { installReporter } from '#app/lib/report';
import { watchTitleBarColors } from '#app/lib/titleBar';
import { configureVoice } from '#app/voice/controller';
import { screenAudioSource, stopNativeScreenAudio } from '#app/voice/screenAudio';
import { upgradeRequired } from '#app/lib/upgrade';
import { UpgradeRequired } from '#app/features/shell/UpgradeRequired';

// A refused build shows nothing but the update screen, signed in or not.
function Gate({ router }: { router: AppRouter }) {
    return upgradeRequired.use() ? <UpgradeRequired /> : <RouterProvider router={router} />;
}

export function Root({ services, router }: { services: Services; router: AppRouter }) {
    const { platform } = services;
    return (
        <StrictMode>
            <ServicesProvider services={services}>
                <QueryClientProvider client={services.queryClient}>
                    {platform.kind === 'desktop' && platform.os === 'mac' && (
                        <div className="drag-region fixed inset-x-0 top-0 z-50 h-7" />
                    )}
                    <Gate router={router} />
                </QueryClientProvider>
            </ServicesProvider>
        </StrictMode>
    );
}

export async function mount(element: HTMLElement, platform: Platform): Promise<void> {
    document.documentElement.dataset.platform = `${platform.kind}-${platform.os}`;
    applyPrefs();
    watchKeyboard();
    const services = createServices(platform);
    installReporter(platform, services.tokens);
    watchTitleBarColors(platform);
    configureVoice({
        screenAudio: screenAudioSource(platform),
        stopScreenAudio: () => stopNativeScreenAudio(platform),
    });
    await services.tokens.load();
    const router = createAppRouter(services);
    platform.onDeepLink?.((url) => void handleDeepLink(services, router, url));
    createRoot(element).render(<Root services={services} router={router} />);
}
