import type { ChatMessage } from './messages';
import type { SystemLine } from './ephemeral';

export type TimelineItem =
    | { kind: 'day'; key: string; label: string }
    | { kind: 'new'; key: string }
    | { kind: 'system'; key: string; line: SystemLine }
    | { kind: 'message'; key: string; message: ChatMessage; cont: boolean };

const GROUP_MS = 5 * 60_000;

const dayLabel = (d: Date) =>
    d
        .toLocaleDateString(undefined, {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
            year: 'numeric',
        })
        .toLowerCase();

export function buildTimeline(
    messages: ChatMessage[],
    lines: SystemLine[] = [],
    lastReadId: string | null = null,
    meId?: string,
): TimelineItem[] {
    const entries = [
        ...messages.map((m) => ({
            at: Date.parse(m.createdAt),
            message: m as ChatMessage | undefined,
            line: undefined as SystemLine | undefined,
        })),
        ...lines.map((l) => ({ at: Date.parse(l.createdAt), message: undefined, line: l })),
    ].sort((a, b) => a.at - b.at);

    const items: TimelineItem[] = [];
    let lastDay = '';
    let prev: ChatMessage | undefined;
    let newShown = false;

    for (const e of entries) {
        const day = new Date(e.at).toDateString();
        if (day !== lastDay) {
            items.push({ kind: 'day', key: `day-${day}`, label: dayLabel(new Date(e.at)) });
            lastDay = day;
            prev = undefined;
        }
        if (e.line) {
            items.push({ kind: 'system', key: e.line.id, line: e.line });
            prev = undefined;
            continue;
        }
        const m = e.message!;
        const unread =
            lastReadId !== null &&
            !m.pending &&
            !m.failed &&
            m.id > lastReadId &&
            m.authorId !== meId;
        if (unread && !newShown) {
            items.push({ kind: 'new', key: 'new' });
            newShown = true;
            prev = undefined;
        }
        const cont =
            !!prev &&
            prev.authorId === m.authorId &&
            !m.replyTo &&
            !prev.deletedAt &&
            !m.content?.startsWith('/me ') &&
            !prev.content?.startsWith('/me ') &&
            Date.parse(m.createdAt) - Date.parse(prev.createdAt) < GROUP_MS;
        items.push({ kind: 'message', key: m.clientKey ?? m.id, message: m, cont });
        prev = m;
    }
    return items;
}

type MessageItem = Extract<TimelineItem, { kind: 'message' }>;

export type TimelineBlock =
    | Exclude<TimelineItem, { kind: 'message' }>
    | { kind: 'run'; key: string; messages: ChatMessage[] };

// Runs keep replies and /me together with the author's other messages; only author and time split them.
export function toRuns(items: TimelineItem[]): TimelineBlock[] {
    const blocks: TimelineBlock[] = [];
    let run: { kind: 'run'; key: string; messages: ChatMessage[] } | null = null;
    for (const item of items) {
        if (item.kind !== 'message') {
            blocks.push(item);
            run = null;
            continue;
        }
        const m = (item as MessageItem).message;
        const prev = run?.messages.at(-1);
        const joins =
            !!prev &&
            prev.authorId === m.authorId &&
            Date.parse(m.createdAt) - Date.parse(prev.createdAt) < GROUP_MS;
        if (run && joins) {
            run.messages.push(m);
        } else {
            run = { kind: 'run', key: item.key, messages: [m] };
            blocks.push(run);
        }
    }
    return blocks;
}
