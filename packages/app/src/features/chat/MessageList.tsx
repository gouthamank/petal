import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Spinner } from '@petal/ui';
import { systemLines } from '../../lib/ephemeral';
import { errorMessage } from '../../lib/errors';
import { loadOlder, messagesQuery } from '../../lib/messages';
import { prefs } from '../../lib/prefs';
import { useServices } from '../../lib/services';
import { flash } from '../../lib/status';
import { targetLabel, type ChatTarget } from '../../lib/target';
import { buildTimeline } from '../../lib/timeline';
import { MessageLine, type LineActions } from './MessageLine';

const NEAR_BOTTOM_PX = 120;

export function MessageList({
    target,
    meId,
    displayName,
    actions,
    lastReadId,
}: {
    target: ChatTarget;
    meId: string;
    displayName(userId: string | null, fallback: string): string;
    actions: LineActions;
    lastReadId: string | null;
}) {
    const { api, queryClient } = useServices();
    const { data, isLoading, error } = useQuery(messagesQuery(api, target.channelId));
    const lines = systemLines.use();
    const showPreviews = prefs.use().density === 'cozy';
    const scroller = useRef<HTMLDivElement>(null);
    const stick = useRef(true);
    const anchor = useRef<{ height: number; top: number } | null>(null);
    const [loadingOlder, setLoadingOlder] = useState(false);

    const timeline = useMemo(
        () =>
            buildTimeline(
                data?.messages ?? [],
                lines.filter((l) => l.channelId === target.channelId),
                lastReadId,
                meId,
            ),
        [data?.messages, lines, target.channelId, lastReadId, meId],
    );

    const last = data?.messages.at(-1);
    useLayoutEffect(() => {
        const el = scroller.current;
        if (!el) return;
        if (anchor.current) {
            el.scrollTop = el.scrollHeight - anchor.current.height + anchor.current.top;
            anchor.current = null;
        } else if (stick.current || last?.authorId === meId) {
            el.scrollTop = el.scrollHeight;
        }
    }, [timeline, last?.authorId, meId]);

    const older = async () => {
        const el = scroller.current;
        if (!el || loadingOlder || !data?.hasMore) return;
        setLoadingOlder(true);
        anchor.current = { height: el.scrollHeight, top: el.scrollTop };
        try {
            await loadOlder(api, queryClient, target.channelId);
        } catch (err) {
            anchor.current = null;
            flash(errorMessage(err), 'error');
        } finally {
            setLoadingOlder(false);
        }
    };

    const onScroll = () => {
        const el = scroller.current;
        if (!el) return;
        stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
        if (el.scrollTop < 80) void older();
    };

    useEffect(() => {
        stick.current = true;
    }, [target.channelId]);

    if (isLoading) {
        return (
            <div className="flex flex-1 items-center justify-center text-dim">
                <Spinner /> loading {targetLabel(target)}…
            </div>
        );
    }
    if (error) return <div className="m-auto text-err">✗ {errorMessage(error)}</div>;

    return (
        <div
            ref={scroller}
            onScroll={onScroll}
            role="log"
            aria-label={`Messages in ${target.name}`}
            className="flex min-h-0 flex-1 flex-col overflow-y-auto py-2"
        >
            <div className="flex-1" />
            {data?.hasMore ? (
                <div className="py-1 text-center text-dim">
                    {loadingOlder ? (
                        <>
                            <Spinner /> loading older messages…
                        </>
                    ) : (
                        <button
                            type="button"
                            onClick={() => void older()}
                            className="hover:text-fg"
                        >
                            ↑ load older messages
                        </button>
                    )}
                </div>
            ) : (
                <p className="py-2 text-center text-dim">
                    ── this is the start of {targetLabel(target)} ──
                </p>
            )}
            {timeline.map((item) => {
                switch (item.kind) {
                    case 'day':
                        return (
                            <p key={item.key} className="mt-3 mb-1 text-center text-dim">
                                ── {item.label} ──
                            </p>
                        );
                    case 'new':
                        return (
                            <p
                                key={item.key}
                                className="my-1 flex items-center gap-[1ch] px-[2ch] text-accent"
                            >
                                <span className="h-px flex-1 bg-accent/50" />
                                new
                                <span className="h-px flex-1 bg-accent/50" />
                            </p>
                        );
                    case 'system':
                        return (
                            <p key={item.key} className="my-1 animate-fade-in text-center text-dim">
                                ── {item.line.text} ──
                            </p>
                        );
                    case 'message':
                        return (
                            <div key={item.key} className="animate-slide-in">
                                <MessageLine
                                    message={item.message}
                                    cont={item.cont}
                                    meId={meId}
                                    role={target.role}
                                    displayName={displayName}
                                    showPreviews={showPreviews}
                                    actions={actions}
                                />
                            </div>
                        );
                }
            })}
        </div>
    );
}
