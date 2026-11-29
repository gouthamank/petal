import type { KeyboardEvent } from 'react';
import { cn } from '@petal/ui';
import type { ChatMessage } from '#app/lib/messages';
import { prefs, updatePrefs, type MessageLayout } from '#app/lib/prefs';
import type { LineActions } from '#app/features/chat/MessageLine';
import { MessageLine } from '#app/features/chat/MessageLine';
import { MessageRun } from '#app/features/chat/MessageRun';

const ME = 'preview-you';
const names: Record<string, string> = { june: 'Junebug', [ME]: 'you' };

const sample = (
    id: string,
    authorId: string,
    content: string,
    minute: number,
    extra: Partial<ChatMessage> = {},
): ChatMessage => ({
    id,
    channelId: 'preview',
    threadId: null,
    thread: null,
    authorId,
    authorName: names[authorId] ?? authorId,
    authorImage: null,
    content,
    replyTo: null,
    mentions: [],
    attachments: [],
    reactions: [],
    editedAt: null,
    deletedAt: null,
    createdAt: new Date(Date.UTC(2026, 0, 1, 9, minute)).toISOString(),
    ...extra,
});

const runs: ChatMessage[][] = [
    [
        sample('p1', 'june', 'swap is on saturday 🌿', 0),
        sample('p2', 'june', `bring cuttings, <@${ME}>?`, 1, {
            mentions: [ME],
            reactions: [{ emoji: '🌸', userIds: [ME] }],
        }),
    ],
    [sample('p3', ME, 'basil and mint, **lots** of mint', 2)],
];

const noop = () => {};
const actions: LineActions = {
    reply: noop,
    edit: noop,
    remove: noop,
    react: noop,
    retry: noop,
    discard: noop,
    open: (url) => url,
};
const lineProps = {
    meId: ME,
    role: null,
    displayName: (id: string | null, fallback: string) => (id && names[id]) || fallback,
    showPreviews: false,
    actions,
};

const options: Array<{ value: MessageLayout; label: string; hint: string }> = [
    { value: 'tree', label: 'tree', hint: 'name above a rule' },
    { value: 'grouped', label: 'avatars', hint: 'avatar beside each run' },
    { value: 'boxed', label: 'boxed', hint: 'a frame per run' },
    { value: 'inline', label: 'inline', hint: 'irc style, one line each' },
];

function Preview({ layout }: { layout: MessageLayout }) {
    if (layout === 'inline') {
        return runs
            .flat()
            .map((m) => <MessageLine key={m.id} message={m} layout="inline" {...lineProps} />);
    }
    return runs.map((run) => (
        <MessageRun key={run[0]!.id} messages={run} layout={layout} {...lineProps} />
    ));
}

export function MessageLayoutPicker() {
    const current = prefs.use().messageLayout;
    const pick = (value: MessageLayout) => updatePrefs({ messageLayout: value });
    const onKey = (e: KeyboardEvent, index: number) => {
        const step =
            e.key === 'ArrowRight' || e.key === 'ArrowDown'
                ? 1
                : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
                  ? -1
                  : 0;
        if (step) {
            e.preventDefault();
            pick(options[(index + step + options.length) % options.length]!.value);
        } else if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            pick(options[index]!.value);
        }
    };

    return (
        <div
            role="radiogroup"
            aria-label="Message layout"
            className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,34ch),1fr))] gap-[2ch]"
        >
            {options.map((o, i) => {
                const selected = o.value === current;
                return (
                    <div
                        key={o.value}
                        role="radio"
                        aria-checked={selected}
                        aria-label={o.label}
                        tabIndex={selected ? 0 : -1}
                        onClick={() => pick(o.value)}
                        onKeyDown={(e) => onKey(e, i)}
                        className={cn(
                            'flex cursor-pointer flex-col overflow-hidden rounded-box border outline-none transition-colors',
                            selected
                                ? 'border-accent'
                                : 'border-line hover:border-dim focus-visible:border-accent',
                        )}
                    >
                        <span className="flex items-baseline gap-[1ch] border-b border-line px-[1ch] py-0.5">
                            <span className={selected ? 'text-accent' : 'text-dim'}>
                                {selected ? '●' : '○'}
                            </span>
                            <span className={cn(selected && 'font-bold text-fg')}>{o.label}</span>
                            <span className="ml-auto truncate text-dim">{o.hint}</span>
                        </span>
                        <div inert className="bg-bg pt-1 pb-2 text-[0.85em]">
                            <Preview layout={o.value} />
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
