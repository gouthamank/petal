import { cn } from '@petal/ui';
import { useMe } from '../shell/useMe';
import { useServerStatus } from './useServerStatus';

export function HomePage() {
    const me = useMe();
    const status = useServerStatus();
    return (
        <div className="mx-auto flex max-w-xl flex-col gap-2 px-6 py-16">
            <h1 className="text-2xl font-semibold tracking-tight">Hi, {me.name}</h1>
            <p className="text-muted">
                Servers and channels arrive next. For now, your account is all set.
            </p>
            <p className="mt-6 inline-flex items-center gap-2 text-sm text-muted">
                <span
                    className={cn(
                        'h-2 w-2 rounded-full',
                        status.state === 'online' && 'bg-success',
                        status.state === 'offline' && 'bg-danger',
                        status.state === 'connecting' && 'bg-muted',
                    )}
                />
                {status.state === 'online'
                    ? `Realtime connected · server v${status.version} · ${status.rttMs} ms`
                    : status.state === 'offline'
                      ? 'Realtime disconnected'
                      : 'Connecting…'}
            </p>
        </div>
    );
}
