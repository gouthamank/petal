import { useEffect } from 'react';
import { useRouter } from '@tanstack/react-router';
import { Button } from '@petal/ui';
import { incomingCalls, RING_TIMEOUT_MS, stopRinging, type IncomingCall } from '../../lib/calls';
import { useRealtime } from '../../lib/realtime';
import { joinVoice } from '../../voice/controller';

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
        void socket?.emitWithAck('call:decline', { channelId: call.channelId });
    };

    return (
        <div
            role="alertdialog"
            aria-label={`${call.name} is calling`}
            className="pointer-events-auto relative w-[40ch] animate-rise rounded-box border border-accent bg-bg px-[2ch] pt-3 pb-2"
        >
            <span className="absolute -top-[0.8em] left-[1ch] bg-bg px-[0.5ch] font-bold text-accent">
                incoming call
            </span>
            <p>
                <span className="animate-blink text-accent">☏</span>{' '}
                <span className="font-bold">{call.name}</span>{' '}
                <span className="text-dim">is calling…</span>
            </p>
            <div className="mt-2 flex justify-end gap-[2ch]">
                <Button variant="danger" onClick={decline}>
                    decline
                </Button>
                <Button variant="primary" onClick={accept} autoFocus>
                    accept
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
