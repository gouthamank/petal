import { cn } from '@petal/ui';
import { usePlatform } from './platform/context';
import { useServerStatus } from './lib/useServerStatus';

export function App() {
    const platform = usePlatform();
    const status = useServerStatus(platform.serverUrl);

    return (
        <main className="flex min-h-screen items-center justify-center p-6">
            <div className="w-full max-w-sm rounded-petal border border-line bg-surface p-8 text-center shadow-sm">
                <div className="mx-auto mb-4 h-10 w-10 rounded-full bg-accent-soft" aria-hidden />
                <h1 className="text-2xl font-semibold tracking-tight">Petal</h1>
                <p className="mt-1 text-sm text-muted">
                    Running on {platform.kind === 'desktop' ? 'desktop' : 'the web'}
                </p>
                <p className="mt-6 inline-flex items-center gap-2 text-sm">
                    <span
                        className={cn(
                            'h-2 w-2 rounded-full',
                            status.state === 'online' && 'bg-success',
                            status.state === 'offline' && 'bg-danger',
                            status.state === 'connecting' && 'bg-muted',
                        )}
                    />
                    {status.state === 'online'
                        ? `Server v${status.version} · ${status.rttMs} ms`
                        : status.state === 'offline'
                          ? 'Server unreachable'
                          : 'Connecting…'}
                </p>
            </div>
        </main>
    );
}
