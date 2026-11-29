import { StrictMode } from 'react';
import { App } from './App';
import { PlatformProvider } from './platform/context';
import type { Platform } from './platform/types';

export function Root({ platform }: { platform: Platform }) {
    return (
        <StrictMode>
            <PlatformProvider platform={platform}>
                <App />
            </PlatformProvider>
        </StrictMode>
    );
}
