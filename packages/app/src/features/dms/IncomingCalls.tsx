import { useEffect } from 'react';
import { useRouter } from '@tanstack/react-router';
import { strings } from '@petal/strings';
import { Button } from '@petal/ui';
import { incomingCalls, RING_TIMEOUT_MS, stopRinging, type IncomingCall } from '#app/lib/calls';
import { useRealtime } from '#app/lib/realtime';
import { rich } from '#app/lib/rich';
import { joinVoice } from '#app/voice/controller';
import { emitAck } from '#app/lib/socket';

const s = strings.dms.incoming;

function Ringing({ call }: { call: IncomingCall }) {
    const { socket } = useRealtime();
    const router = useRouter();

    useEffect(() => {
        const t = setTimeout(
            () => stopRinging(call.channelId),
            call.at + RING_TIMEOUT_MS - Date.now(),
        );
        return () => clearTimeout(t);
    }, [call]);

    const accept = () => {
        stopRinging(call.channelId);
        if (!socket) return;
        void router.navigate({ to: '/dm/$channelId', params: { channelId: call.channelId } });
        void joinVoice(socket, call.channelId, null);
    };
    const decline = () => {
        stopRinging(call.channelId);
        if (socket) void emitAck(socket, 'call:decline', { channelId: call.channelId });
    };

    return (
        <div
            role="alertdialog"
            aria-label={s.label(call.name)}
            className="pointer-events-auto relative w-[40ch] animate-rise rounded-box border border-accent bg-bg px-[2ch] pt-3 pb-2"
        >
            <span className="absolute -top-[0.8em] left-[1ch] bg-bg px-[0.5ch] font-bold text-accent">
                {s.title}
            </span>
            <p>
                <span className="animate-blink text-accent">☏</span>{' '}
                <span className="text-dim">
                    {rich(s.calling, {
                        name: <span className="petal-content font-bold text-fg">{call.name}</span>,
                    })}
                </span>
            </p>
            <div className="mt-2 flex justify-end gap-[2ch]">
                <Button variant="danger" onClick={decline}>
                    {s.decline}
                </Button>
                <Button variant="primary" onClick={accept} autoFocus>
                    {s.accept}
                </Button>
            </div>
        </div>
    );
}

export function IncomingCalls() {
    const calls = incomingCalls.use();
    if (!calls.length) return null;
    return (
        <div className="pointer-events-none fixed top-10 right-4 z-40 flex flex-col gap-4">
            {calls.map((c) => (
                <Ringing key={c.channelId} call={c} />
            ))}
        </div>
    );
}
