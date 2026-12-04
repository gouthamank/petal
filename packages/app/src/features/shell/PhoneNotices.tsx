import { strings } from '@petal/strings';
import { cn, Icon } from '@petal/ui';
import { useRealtime } from '#app/lib/realtime';
import { useServices } from '#app/lib/services';
import { status } from '#app/lib/status';
import { updateReady } from '#app/lib/updates';
import { newerAvailable } from '#app/lib/upgrade';
import { voice } from '#app/voice/store';

const s = strings.shell.status;

export function PhoneBanner() {
    const { state } = useRealtime();
    const call = voice.use().status;
    const calling = call === 'joining' || call === 'reconnecting';
    if (state === 'online' && !calling) return null;
    return (
        <div
            role="status"
            aria-label={state === 'online' ? undefined : s.connection}
            className={cn(
                'flex shrink-0 animate-fade-in items-center gap-[1ch] border-b border-line px-[2ch] py-1 text-[0.9em]',
                state === 'offline' || calling ? 'bg-warn/10 text-warn' : 'text-dim',
            )}
        >
            {state !== 'online' ? (
                <>○ {state === 'offline' ? s.reconnecting : s.connecting}</>
            ) : (
                calling && (
                    <>
                        <Icon name="call" /> {strings.voice.bar.status[call]}
                    </>
                )
            )}
        </div>
    );
}

export function PhoneToast() {
    const message = status.use();
    const { platform } = useServices();
    const update = updateReady.use();
    const newer = newerAvailable.use();
    const action =
        update && platform.updates
            ? { label: s.update(update), run: () => platform.updates?.install() }
            : newer && !platform.updates
              ? { label: s.newer, run: () => window.location.reload() }
              : null;

    return (
        <div className="pointer-events-none relative z-20">
            <div className="absolute inset-x-[2ch] bottom-2 flex flex-col gap-2">
                {action && (
                    <button
                        type="button"
                        onClick={action.run}
                        className="pointer-events-auto min-h-[44px] animate-rise rounded-box border border-accent bg-bg px-[2ch] text-left text-accent shadow-lg outline-none focus-visible:bg-select"
                    >
                        <span aria-hidden>↑</span> {action.label}
                    </button>
                )}
                <div role="status" className={cn(!message && 'sr-only')}>
                    {message && (
                        <div
                            key={message.id}
                            className={cn(
                                'pointer-events-auto animate-rise rounded-box border border-line bg-bg-2 px-[2ch] py-2 shadow-lg',
                                message.tone === 'error' && 'border-err text-err',
                                message.tone === 'success' && 'text-ok',
                            )}
                        >
                            {message.text}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
