import { useEffect, useState } from 'react';
import { strings } from '@petal/strings';
import { Box, Button } from '@petal/ui';
import { links } from '#app/lib/links';
import { useServices } from '#app/lib/services';
import { updateReady } from '#app/lib/updates';
import { leaveVoice } from '#app/voice/controller';

const s = strings.shell.upgrade;
const RELOADED_KEY = 'petal.upgradeReloaded';

type Step = 'checking' | 'downloading' | 'ready' | 'failed';

export function UpgradeRequired() {
    const { platform } = useServices();
    const updates = platform.updates;
    const [step, setStep] = useState<Step>(() => (updateReady.get() ? 'ready' : 'checking'));

    useEffect(() => {
        void leaveVoice();
    }, []);

    useEffect(() => {
        if (updates) {
            const off = updates.onReady(() => setStep('ready'));
            void updates.check().then((result) => {
                setStep((current) =>
                    current === 'ready' || result === 'ready'
                        ? 'ready'
                        : result === 'downloading'
                          ? 'downloading'
                          : 'failed',
                );
            });
            return off;
        }
        // One automatic reload per session picks up the new build; a second refusal waits for the button.
        try {
            if (!sessionStorage.getItem(RELOADED_KEY)) {
                sessionStorage.setItem(RELOADED_KEY, '1');
                window.location.reload();
            }
        } catch {
            // Storage blocked: fall back to the button.
        }
    }, [updates]);

    return (
        <div className="flex h-screen items-center justify-center bg-bg px-[2ch]">
            <Box
                title={<span className="font-bold text-fg">{s.title}</span>}
                className="flex w-full max-w-[52ch] animate-rise flex-col gap-3"
            >
                {updates ? (
                    <>
                        <p>{s.desktopBody}</p>
                        {step === 'ready' ? (
                            <div>
                                <Button variant="primary" onClick={() => updates.install()}>
                                    {s.restart}
                                </Button>
                            </div>
                        ) : step === 'failed' ? (
                            <>
                                <p className="text-dim">{s.unavailable}</p>
                                <div>
                                    <a
                                        href={links.download}
                                        target="_blank"
                                        rel="noreferrer noopener"
                                        className="text-accent underline"
                                    >
                                        {s.download}
                                    </a>
                                </div>
                            </>
                        ) : (
                            <p className="text-dim" role="status">
                                {step === 'checking' ? s.checking : s.downloading}
                            </p>
                        )}
                    </>
                ) : (
                    <>
                        <p>{s.webBody}</p>
                        <div>
                            <Button variant="primary" onClick={() => window.location.reload()}>
                                {s.reload}
                            </Button>
                        </div>
                    </>
                )}
            </Box>
        </div>
    );
}
