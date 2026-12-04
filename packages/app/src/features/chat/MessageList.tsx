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
import { isAfter } from '@petal/protocol';
import { Icon, Spinner } from '@petal/ui';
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
import { MessageSheet } from './MessageSheet';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { focusComposer } from '#app/lib/regions';
import { keymap, matches } from '#app/lib/keymap';
import type { ChatMessage } from '#app/lib/messages';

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
    // Arrows still move rows from a message's toolbar button, where focus lands after its menu.
    const row = (e.target as HTMLElement).closest<HTMLElement>('[data-message-id]');
    if (!row || !e.currentTarget.contains(row)) return;
    if (e.key === 'Escape') {
        e.preventDefault();
        return focusComposer();
    }
    const all = rows(e.currentTarget);
    const at = all.indexOf(row);
    const vim = prefs.get().vimKeys;
    const next =
        e.key === 'ArrowUp' || (vim && matches(e, keymap.vimPrev.keys[0]!))
            ? all[at - 1]
            : e.key === 'ArrowDown' || (vim && matches(e, keymap.vimNext.keys[0]!))
              ? all[at + 1]
              : e.key === 'Home'
                ? all[0]
                : e.key === 'End'
                  ? all.at(-1)
                  : undefined;
    if (!next) return;
    e.preventDefault();
    // Keeps vim j/k from also stepping to the next channel.
    e.stopPropagation();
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
    const phone = useMediaQuery(PHONE);
    const [sheetFor, setSheetFor] = useState<ChatMessage | null>(null);
    const lineActions = useMemo(() => ({ ...actions, sheet: setSheetFor }), [actions]);
    const [atBottom, setAtBottom] = useState(true);
    // The newest message seen while at the bottom; anything newer from someone else counts as unseen.
    const [seenId, setSeenId] = useState<string | null>(null);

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
    const lineProps = {
        meId,
        permissions: target.permissions,
        displayName,
        showPreviews,
        actions: lineActions,
        phone,
    };

    const last = data?.messages.at(-1);
    useEffect(() => {
        if (atBottom && last && !last.pending) setSeenId(last.id);
    }, [atBottom, last]);
    const unseen = atBottom
        ? 0
        : (data?.messages ?? []).filter(
              (m) => !m.pending && m.authorId !== meId && isAfter(m.id, seenId),
          ).length;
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
        setAtBottom(stick.current);
        if (el.scrollTop < 80) void older();
    };

    useEffect(() => {
        stick.current = true;
        setAtBottom(true);
    }, [target.channelId, scope.threadId]);

    // Images grow their line after the list has scrolled; keep the bottom in view if it was.
    useEffect(() => {
        const el = scroller.current;
        if (!el) return;
        const keep = (e: Event) => {
            if (e.target instanceof HTMLImageElement && stick.current)
                el.scrollTop = el.scrollHeight;
        };
        el.addEventListener('load', keep, true);
        return () => el.removeEventListener('load', keep, true);
    }, [isLoading]);

    if (isLoading) {
        return (
            <div className="flex flex-1 items-center justify-center text-dim">
                <Spinner /> {rich(s.loading, { target: <Content>{targetLabel(target)}</Content> })}
            </div>
        );
    }
    if (error)
        return (
            <div className="m-auto text-err">
                <Icon name="cross" /> {errorMessage(error)}
            </div>
        );

    return (
        <div className="relative flex min-h-0 flex-1 flex-col">
            <div
                ref={scroller}
                onScroll={onScroll}
                role="log"
                data-region="messages"
                aria-label={inThread ? s.threadLabel : s.label(target.name)}
                tabIndex={0}
                onFocus={(e) => {
                    if (e.target === e.currentTarget) rows(e.currentTarget).at(-1)?.focus();
                }}
                onKeyDown={(e) => moveFocus(e)}
                className="flex min-h-0 flex-1 flex-col overflow-y-auto py-2"
            >
                {/* Messages settle at the bottom like a chat; a phone thread reads down from its root. */}
                {!(inThread && phone) && <div className="flex-1" />}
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
                ) : data?.root && phone ? (
                    <>
                        <div className="mx-[2ch] mt-1 rounded-box border border-line pb-1.5">
                            <MessageRun
                                messages={[data.root]}
                                layout={layout === 'inline' ? 'tree' : layout}
                                {...lineProps}
                            />
                        </div>
                        <p className="my-2 flex items-center gap-[1ch] px-[2ch] text-dim">
                            <span className="h-px flex-1 bg-line" />
                            {data.messages.length ? s.replies : s.noReplies}
                            <span className="h-px flex-1 bg-line" />
                        </p>
                    </>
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
                                <p
                                    key={item.key}
                                    className="my-1 animate-fade-in text-center text-dim"
                                >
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
            {unseen > 0 && (
                <button
                    type="button"
                    onClick={() => {
                        const el = scroller.current;
                        el?.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
                    }}
                    className="absolute bottom-2 left-1/2 min-h-[32px] -translate-x-1/2 animate-rise rounded-full bg-accent px-[1.5ch] font-bold text-accent-ink shadow-lg hover:brightness-110 outline-none focus-visible:ring-2 focus-visible:ring-fg"
                >
                    <span aria-hidden>↓ </span>
                    {s.jumpNew(unseen)}
                </button>
            )}
            <MessageSheet
                message={sheetFor}
                onClose={() => setSheetFor(null)}
                meId={meId}
                permissions={target.permissions}
                displayName={displayName}
                actions={actions}
            />
        </div>
    );
}
