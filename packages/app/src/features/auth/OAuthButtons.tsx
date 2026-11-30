import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { OAuthProvider } from '@petal/protocol';
import { strings } from '@petal/strings';
import { Button, Notice } from '@petal/ui';
import { configQuery } from '#app/lib/queries';
import { useServices } from '#app/lib/services';

const s = strings.auth.oauth;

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
        <div className="flex flex-col gap-2">
            <p className="text-center text-dim">── {s.or} ──</p>
            <div className="flex flex-wrap justify-center gap-[3ch]">
                {config.providers.map((provider) => (
                    <Button key={provider} onClick={() => void start(provider)}>
                        {s.continueWith(s.providers[provider])}
                    </Button>
                ))}
            </div>
            {waiting && <Notice>{s.waiting}</Notice>}
        </div>
    );
}
