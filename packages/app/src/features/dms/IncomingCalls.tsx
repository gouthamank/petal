import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { useRouter } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { strings } from '@petal/strings';
import { Avatar, Button, cn, Icon } from '@petal/ui';
import { incomingCalls, RING_TIMEOUT_MS, stopRinging, type IncomingCall } from '#app/lib/calls';
import { dmsQuery } from '#app/lib/dms';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { useRealtime } from '#app/lib/realtime';
import { rich } from '#app/lib/rich';
import { useServices } from '#app/lib/services';
import { joinVoice } from '#app/voice/controller';
import { emitAck } from '#app/lib/socket';

const s = strings.dms.incoming;
// A sideways swipe past this declines, like dismissing a notification.
const SWIPE_PX = 96;

function useAnswer(call: IncomingCall) {
    const { socket } = useRealtime();
    const router = useRouter();

    useEffect(() => {
        const t = setTimeout(
            () => stopRinging(call.channelId),
            call.at + RING_TIMEOUT_MS - Date.now(),
        );
        return () => clearTimeout(t);
    }, [call]);

    return {
        accept: () => {
            stopRinging(call.channelId);
            if (!socket) return;
            void router.navigate({
                to: '/dm/$channelId/call',
                params: { channelId: call.channelId },
            });
            void joinVoice(socket, call.channelId, null);
        },
        decline: () => {
            stopRinging(call.channelId);
            if (socket) void emitAck(socket, 'call:decline', { channelId: call.channelId });
        },
    };
}

function Ringing({ call }: { call: IncomingCall }) {
    const { accept, decline } = useAnswer(call);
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
                <Icon name="call" className="animate-blink text-accent" />{' '}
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

function RingingBanner({ call }: { call: IncomingCall }) {
    const { api } = useServices();
    const { accept, decline } = useAnswer(call);
    const image = useQuery(dmsQuery(api))
        .data?.find((d) => d.id === call.channelId)
        ?.participants.find((p) => p.userId === call.userId)?.image;
    const [dx, setDx] = useState(0);
    const [leaving, setLeaving] = useState<-1 | 1 | null>(null);
    const start = useRef<number | null>(null);

    const down = (e: PointerEvent<HTMLDivElement>) => {
        if ((e.target as HTMLElement).closest('button')) return;
        start.current = e.clientX;
        e.currentTarget.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
        if (start.current !== null) setDx(e.clientX - start.current);
    };
    const up = () => {
        if (start.current === null) return;
        start.current = null;
        if (Math.abs(dx) > SWIPE_PX) setLeaving(dx > 0 ? 1 : -1);
        else setDx(0);
    };

    return (
        <div
            role="alertdialog"
            aria-label={s.label(call.name)}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onTransitionEnd={(e) => {
                if (leaving && e.propertyName === 'transform') decline();
            }}
            style={{
                transform: leaving
                    ? `translateX(${leaving * 110}%)`
                    : dx
                      ? `translateX(${dx}px)`
                      : undefined,
                opacity: leaving ? 0 : 1 - Math.min(Math.abs(dx) / 300, 0.6),
                transition:
                    start.current !== null
                        ? 'none'
                        : 'transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1), opacity 220ms',
            }}
            className="pointer-events-auto flex touch-pan-y animate-rise items-center gap-[1.5ch] rounded-box border border-accent bg-bg px-[1.5ch] py-3 shadow-lg select-none"
        >
            <span aria-hidden className="contents">
                <Avatar name={call.name} src={api.assetUrl(image ?? null)} size={44} />
            </span>
            <span className="min-w-0 flex-1 leading-tight">
                <b className="petal-content block truncate">{call.name}</b>
                <span className="block truncate text-[0.9em] text-dim">
                    <Icon name="call" className="animate-blink text-accent" /> {s.title}
                </span>
            </span>
            <button
                type="button"
                onClick={decline}
                aria-label={s.decline}
                className="grid h-[48px] w-[48px] shrink-0 place-items-center rounded-full bg-err text-bg outline-none hover:brightness-110 focus-visible:ring-2 focus-visible:ring-fg"
            >
                <Icon name="leave" large />
            </button>
            <button
                type="button"
                onClick={accept}
                aria-label={s.accept}
                autoFocus
                className="grid h-[48px] w-[48px] shrink-0 place-items-center rounded-full bg-ok text-bg outline-none hover:brightness-110 focus-visible:ring-2 focus-visible:ring-fg"
            >
                <Icon name="call" large />
            </button>
        </div>
    );
}

export function IncomingCalls() {
    const calls = incomingCalls.use();
    const phone = useMediaQuery(PHONE);
    if (!calls.length) return null;
    return (
        <div
            className={cn(
                'pointer-events-none fixed z-40 flex flex-col gap-4',
                phone
                    ? 'inset-x-2 top-[max(0.5rem,env(safe-area-inset-top))] gap-2'
                    : 'top-10 right-4',
            )}
        >
            {calls.map((c) =>
                phone ? (
                    <RingingBanner key={c.channelId} call={c} />
                ) : (
                    <Ringing key={c.channelId} call={c} />
                ),
            )}
        </div>
    );
}
