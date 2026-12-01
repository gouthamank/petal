import {
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    type KeyboardEvent,
    type ReactNode,
} from 'react';
import { useQuery } from '@tanstack/react-query';
import { list, strings } from '@petal/strings';
import { Spinner } from '@petal/ui';
import { systemLines, type SystemLine } from '#app/lib/ephemeral';
import { errorMessage } from '#app/lib/errors';
import { loadOlder, timelineQuery, type Scope } from '#app/lib/messages';
import { activeLayout, prefs } from '#app/lib/prefs';
import { Content, rich } from '#app/lib/rich';
import { useServices } from '#app/lib/services';
import { flash } from '#app/lib/status';
import { targetLabel, type ChatTarget } from '#app/lib/target';
import { buildTimeline, toRuns, type TimelineBlock, type TimelineItem } from '#app/lib/timeline';
import { MessageLine, type LineActions } from './MessageLine';
import { MessageRun } from './MessageRun';

const NEAR_BOTTOM_PX = 120;

const s = strings.chat.list;

function startOf(target: ChatTarget, meId: string): ReactNode {
    if (target.glyph === '#')
        return rich(s.start.channel, { channel: <Content>{targetLabel(target)}</Content> });
    if (target.glyph === '@') return rich(s.start.dm, { name: <Content>{target.name}</Content> });
    const others = target.members.filter((m) => m.userId !== meId).map((m) => m.name);
    const names = <Content>{list(others)}</Content>;
    return others.join(', ') === target.name
        ? rich(s.start.group, { names })
        : rich(s.start.namedGroup, { group: <Content>{target.name}</Content>, names });
}

function systemText(line: SystemLine): ReactNode {
    if (!line.values) return line.text;
    return rich(
        line.text,
        Object.fromEntries(
            Object.entries(line.values).map(([k, v]) => [k, <Content key={k}>{v}</Content>]),
        ),
    );
}

const rows = (list: HTMLElement) => [...list.querySelectorAll<HTMLElement>('[data-message-id]')];

// The list is one tab stop; arrows move between messages, and a focused message shows its actions.
function moveFocus(e: KeyboardEvent<HTMLDivElement>) {
    const row = e.target as HTMLElement;
    if (!row.matches('[data-message-id]')) return;
    const all = rows(e.currentTarget);
    const at = all.indexOf(row);
    const next =
        e.key === 'ArrowUp'
            ? all[at - 1]
            : e.key === 'ArrowDown'
              ? all[at + 1]
              : e.key === 'Home'
                ? all[0]
                : e.key === 'End'
                  ? all.at(-1)
                  : undefined;
    if (!next) return;
    e.preventDefault();
    next.focus();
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
    const layout = activeLayout(p);
    const showPreviews = p.imagePreviews;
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
    const lineProps = { meId, permissions: target.permissions, displayName, showPreviews, actions };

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
                <Spinner /> {rich(s.loading, { target: <Content>{targetLabel(target)}</Content> })}
            </div>
        );
    }
    if (error) return <div className="m-auto text-err">✗ {errorMessage(error)}</div>;

    return (
        <div
            ref={scroller}
            onScroll={onScroll}
            role="log"
            aria-label={inThread ? s.threadLabel : s.label(target.name)}
            tabIndex={0}
            onFocus={(e) => {
                if (e.target === e.currentTarget) rows(e.currentTarget).at(-1)?.focus();
            }}
            onKeyDown={(e) => moveFocus(e)}
            className="flex min-h-0 flex-1 flex-col overflow-y-auto py-2"
        >
            <div className="flex-1" />
            {data?.hasMore ? (
                <div className="py-1 text-center text-dim">
                    {loadingOlder ? (
                        <>
                            <Spinner /> {s.loadingOlder}
                        </>
                    ) : (
                        <button
                            type="button"
                            onClick={() => void older()}
                            className="hover:text-fg"
                        >
                            <span aria-hidden>↑</span> {s.loadOlder}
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
                        ── {data.messages.length ? s.replies : s.noReplies} ──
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
                                {s.new}
                                <span className="h-px flex-1 bg-accent/50" />
                            </p>
                        );
                    case 'system':
                        return (
                            <p key={item.key} className="my-1 animate-fade-in text-center text-dim">
                                ── {systemText(item.line)} ──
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
