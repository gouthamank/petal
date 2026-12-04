import { useEffect, useState, type ReactNode } from 'react';
import { useRouter, type ErrorComponentProps } from '@tanstack/react-router';
import { fill, strings } from '@petal/strings';
import { Box, Button } from '@petal/ui';
import { ApiError } from '#app/lib/api';
import { reportError } from '#app/lib/report';

const BACKOFF_S = [2, 4, 8, 16, 30];

export function RouteError({ error }: ErrorComponentProps) {
    const unreachable = error instanceof ApiError && error.code === 'NETWORK';
    useEffect(() => {
        if (!unreachable) reportError(error, 'boundary');
    }, [error, unreachable]);
    return unreachable ? <Unreachable /> : <Crashed />;
}

function Frame({ title, children }: { title: string; children: ReactNode }) {
    return (
        <div className="flex min-w-0 flex-1 justify-center px-[2ch] py-[20vh]">
            <Box
                title={<span className="font-bold text-fg">{title}</span>}
                className="flex w-full max-w-[52ch] animate-rise flex-col gap-3"
            >
                {children}
            </Box>
        </div>
    );
}

function Unreachable() {
    const router = useRouter();
    const s = strings.shell.unreachable;
    const [attempt, setAttempt] = useState(0);
    const [left, setLeft] = useState(BACKOFF_S[0]!);
    const [retrying, setRetrying] = useState(false);

    const retry = () => {
        setRetrying(true);
        void router.invalidate().finally(() => {
            setRetrying(false);
            setAttempt((n) => n + 1);
        });
    };

    useEffect(() => {
        setLeft(BACKOFF_S[Math.min(attempt, BACKOFF_S.length - 1)]!);
        const tick = setInterval(() => setLeft((n) => n - 1), 1000);
        return () => clearInterval(tick);
    }, [attempt]);

    useEffect(() => {
        if (left <= 0 && !retrying) retry();
    });

    useEffect(() => {
        window.addEventListener('online', retry);
        return () => window.removeEventListener('online', retry);
    });

    return (
        <Frame title={s.title}>
            <p>{s.body}</p>
            <div className="flex items-center gap-[2ch]">
                <Button variant="primary" disabled={retrying} onClick={retry}>
                    {s.retry}
                </Button>
                <span className="text-dim" role="status">
                    {retrying ? s.retrying : fill(s.retryIn, { seconds: Math.max(left, 0) })}
                </span>
            </div>
        </Frame>
    );
}

function Crashed() {
    const s = strings.shell.crashed;
    return (
        <Frame title={s.title}>
            <div>
                <Button variant="primary" onClick={() => window.location.reload()}>
                    {s.reload}
                </Button>
            </div>
        </Frame>
    );
}
