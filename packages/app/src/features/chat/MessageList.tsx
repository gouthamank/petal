import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Spinner } from '@petal/ui';
import { systemLines } from '#app/lib/ephemeral';
import { errorMessage } from '#app/lib/errors';
import { loadOlder, timelineQuery, type Scope } from '#app/lib/messages';
import { activeLayout, prefs } from '#app/lib/prefs';
import { useServices } from '#app/lib/services';
import { flash } from '#app/lib/status';
import { targetLabel, type ChatTarget } from '#app/lib/target';
import { buildTimeline, toRuns, type TimelineBlock, type TimelineItem } from '#app/lib/timeline';
import { MessageLine, type LineActions } from './MessageLine';
import { MessageRun } from './MessageRun';

const NEAR_BOTTOM_PX = 120;

function startOf(target: ChatTarget, meId: string): string {
    if (target.glyph === '#') return `this is the start of ${targetLabel(target)}`;
    const others = target.members.filter((m) => m.userId !== meId).map((m) => m.name);
    if (target.glyph === '@') return `this is the start of your conversation with ${target.name}`;
    const names = others.join(', ');
    return names === target.name
        ? `this is the start of your group with ${names}`
        : `this is the start of ${target.name} · with ${names}`;
}

export function MessageList({
    target,
    scope,
    meId,
    displayName,
    actions,
    lastReadId,
}: {
    target: ChatTarget;
    scope: Scope;
    meId: string;
    displayName(userId: string | null, fallback: string): string;
    actions: LineActions;
    lastReadId: string | null;
}) {
    const { api, queryClient } = useServices();
    const { data, isLoading, error } = useQuery(timelineQuery(api, scope));
    const inThread = !!scope.threadId;
    const lines = systemLines.use();
    const p = prefs.use();
    const { density } = p;
    const layout = activeLayout(p);
    const showPreviews = density !== 'dense';
    const scroller = useRef<HTMLDivElement>(null);
    const stick = useRef(true);
    const anchor = useRef<{ height: number; top: number } | null>(null);
    const [loadingOlder, setLoadingOlder] = useState(false);

    const timeline = useMemo(
        () =>
            buildTimeline(
                data?.messages ?? [],
                inThread ? [] : lines.filter((l) => l.channelId === target.channelId),
                lastReadId,
                meId,
            ),
        [data?.messages, lines, target.channelId, lastReadId, meId, inThread],
    );

    const blocks: Array<TimelineItem | TimelineBlock> = useMemo(
        () => (layout === 'inline' ? timeline : toRuns(timeline)),
        [timeline, layout],
    );
    const lineProps = { meId, role: target.role, displayName, showPreviews, actions };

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
            await loadOlder(api, queryClient, scope);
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
    }, [target.channelId, scope.threadId]);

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
            aria-label={inThread ? 'Thread replies' : `Messages in ${target.name}`}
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
            ) : data?.root ? (
                <div className="border-b border-line pb-2">
                    {layout === 'inline' ? (
                        <MessageLine message={data.root} layout={layout} {...lineProps} />
                    ) : (
                        <MessageRun messages={[data.root]} layout={layout} {...lineProps} />
                    )}
                    <p className="mt-1 px-[2ch] text-dim">
                        ── {data.messages.length ? 'replies' : 'no replies yet'} ──
                    </p>
                </div>
            ) : (
                <p className="py-2 text-center text-dim">── {startOf(target, meId)} ──</p>
            )}
            {blocks.map((item) => {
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
                                    layout="inline"
                                    {...lineProps}
                                />
                            </div>
                        );
                    case 'run':
                        return (
                            <MessageRun
                                key={item.key}
                                messages={item.messages}
                                layout={layout === 'inline' ? 'tree' : layout}
                                {...lineProps}
                            />
                        );
                }
            })}
        </div>
    );
}
