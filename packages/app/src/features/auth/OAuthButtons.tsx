import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { OAuthProvider } from '@petal/protocol';
import { Button, Notice } from '@petal/ui';
import { configQuery } from '../../lib/queries';
import { useServices } from '../../lib/services';

const labels: Record<OAuthProvider, string> = { github: 'GitHub', google: 'Google' };

export function OAuthButtons() {
    const { api, auth, platform } = useServices();
    const config = useQuery(configQuery(api)).data;
    const [waiting, setWaiting] = useState(false);

    if (!config?.providers.length) return null;

    const start = async (provider: OAuthProvider) => {
        if (platform.kind === 'desktop') {
            platform.openExternal(`${platform.serverUrl}/api/desktop/oauth/${provider}`);
            setWaiting(true);
            return;
        }
        await auth.signIn.social({
            provider,
            callbackURL: config.appUrl,
            errorCallbackURL: `${config.appUrl}/sign-in`,
        });
    };

    return (
        <div className="flex flex-col gap-3">
            <div className="flex items-center gap-3 text-xs text-muted">
                <span className="h-px flex-1 bg-line" />
                or
                <span className="h-px flex-1 bg-line" />
            </div>
            {config.providers.map((provider) => (
                <Button
                    key={provider}
                    variant="quiet"
                    type="button"
                    onClick={() => void start(provider)}
                >
                    Continue with {labels[provider]}
                </Button>
            ))}
            {waiting && <Notice>Finish signing in in your browser, then come back here.</Notice>}
        </div>
    );
}
