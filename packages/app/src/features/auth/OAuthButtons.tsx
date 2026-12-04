import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { OAuthProvider } from '@petal/protocol';
import { strings } from '@petal/strings';
import { Notice } from '@petal/ui';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { configQuery } from '#app/lib/queries';
import { useServices } from '#app/lib/services';
import { AuthButton } from './AuthLayout';

const s = strings.auth.oauth;

export function OAuthButtons({ redirect }: { redirect?: string }) {
    const { api, auth, platform } = useServices();
    const phone = useMediaQuery(PHONE);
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
            callbackURL: `${config.appUrl}${redirect ?? ''}`,
            errorCallbackURL: `${config.appUrl}/sign-in`,
        });
    };

    return (
        <div className="flex flex-col gap-2">
            {phone ? (
                <p className="my-1 flex items-center gap-[1.5ch] text-dim before:flex-1 before:border-t before:border-line after:flex-1 after:border-t after:border-line">
                    {s.or}
                </p>
            ) : (
                <p className="text-center text-dim">── {s.or} ──</p>
            )}
            <div
                className={
                    phone ? 'flex flex-col gap-2.5' : 'flex flex-wrap justify-center gap-[3ch]'
                }
            >
                {config.providers.map((provider) => (
                    <AuthButton key={provider} onClick={() => void start(provider)}>
                        {s.continueWith(s.providers[provider])}
                    </AuthButton>
                ))}
            </div>
            {waiting && <Notice>{s.waiting}</Notice>}
        </div>
    );
}
