import { memo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { list, plural, strings } from '@petal/strings';
import {
    Button,
    cn,
    Icon,
    IconButton,
    Menu,
    MenuGrid,
    MenuGridItem,
    MenuTrigger,
    nameColor,
    Popover,
    PopoverAnchor,
    PopoverContent,
    RowMore,
    Tooltip,
} from '@petal/ui';
import type { ChatMessage } from '#app/lib/messages';
import { can } from '#app/lib/permissions';
import type { MessageLayout } from '#app/lib/prefs';
import { ago, fileSize, plainText, quickReactions, rememberReaction, time } from './format';
import { EmojiPicker } from './EmojiPicker';
import { prefs } from '#app/lib/prefs';
import { decodeMentions } from '#app/lib/mentions';
import { Content } from '#app/lib/rich';
import { viewer, viewerScope } from '#app/lib/viewer';
import { ReactionChip } from './ReactionChip';
import { Markdown } from './Markdown';
import { UserName } from '#app/features/profile/UserName';
import { useLongPress } from '#app/lib/longPress';
import { selectingText } from './selectText';
import { keymap, matches } from '#app/lib/keymap';
import { flash } from '#app/lib/status';

const s = strings.chat;
const t = s.message;

// Mounted only while the reaction menu is open, so lines don't each subscribe to preferences.
function QuickReactions({ onPick, onMore }: { onPick(emoji: string): void; onMore(): void }) {
    const recent = prefs.use().recentReactions;
    return (
        <>
            {quickReactions(recent).map((emoji) => (
                <MenuGridItem key={emoji} label={t.reactWith(emoji)} onSelect={() => onPick(emoji)}>
                    {emoji}
                </MenuGridItem>
            ))}
            <MenuGridItem label={t.moreReactions} onSelect={onMore}>
                ⋯
            </MenuGridItem>
        </>
    );
}

export interface LineActions {
    reply(m: ChatMessage): void;
    edit(m: ChatMessage): void;
    remove(m: ChatMessage): void;
    react(m: ChatMessage, emoji: string): void;
    retry(m: ChatMessage): void;
    discard(m: ChatMessage): void;
    open(url: string): string;
    thread?(m: ChatMessage): void;
    // Phones: a long-press opens the message sheet in place of the hover toolbar.
    sheet?(m: ChatMessage): void;
}

export interface MessageLineProps {
    message: ChatMessage;
    layout: MessageLayout;
    meId: string;
    permissions: number;
    displayName(userId: string | null, fallback: string): string;
    showPreviews: boolean;
    actions: LineActions;
    phone?: boolean;
    // Off for the first line of a run that animates in as a whole.
    enter?: boolean;
}

export const MessageLine = memo(function MessageLine({
    message: m,
    layout,
    meId,
    permissions,
    displayName,
    showPreviews,
    actions,
    phone = false,
    enter = true,
}: MessageLineProps) {
    const [confirming, setConfirming] = useState(false);
    const mine = m.authorId === meId;
    // Decided at mount: the line keeps its key when the server's copy replaces the pending one.
    const [sent] = useState(() => enter && !!m.pending && mine);
    const name = displayName(m.authorId, m.authorName);
    const color = nameColor(m.authorId ?? m.authorName, mine);
    const isAction = !!m.content?.startsWith('/me ') && !m.deletedAt;
    const live = !m.pending && !m.failed && !m.deletedAt;
    const canDelete = mine || can(permissions, 'manageMessages');
    const canReact = can(permissions, 'addReactions');
    const mentionsMe = !mine && !m.deletedAt && m.mentions.includes(meId);
    const label = (id: string) => displayName(id, s.unknownUser);
    const preview = (text: string) => plainText(decodeMentions(text, label));
    const selecting = selectingText.use() === m.id;
    const press = useLongPress(
        phone && live && !selecting && actions.sheet ? () => actions.sheet?.(m) : undefined,
        { native: 'a[href]' },
    );

    // Deleting removes the focused row, so focus steps to its neighbour first.
    const removeFrom = (row: HTMLElement | null) => {
        const message = row?.closest<HTMLElement>('[data-message-id]');
        const log = message?.closest('[role="log"]');
        if (message && log?.contains(document.activeElement)) {
            const all = [...log.querySelectorAll<HTMLElement>('[data-message-id]')];
            const at = all.indexOf(message);
            (all[at + 1] ?? all[at - 1])?.focus();
        }
        actions.remove(m);
    };

    const onDelete = (e: MouseEvent<HTMLElement>) => {
        if (e.shiftKey) removeFrom(e.currentTarget);
        else setConfirming(true);
    };

    const [picking, setPicking] = useState(false);
    // Set while the reaction menu hands over to the picker, so the menu doesn't pull focus back.
    const openingPicker = useRef(false);
    const react = (emoji: string) => {
        // Taking a reaction back isn't picking it, so it doesn't count as recent.
        const taken = m.reactions.some((r) => r.emoji === emoji && r.userIds.includes(meId));
        if (!taken) rememberReaction(emoji);
        actions.react(m, emoji);
    };

    // The toolbar hides once the row loses focus, so a closing menu can't return to its button.
    const backToRow = (e: Event) => {
        if (openingPicker.current) {
            openingPicker.current = false;
            return e.preventDefault();
        }
        const row = document.querySelector<HTMLElement>(`[data-message-id="${m.id}"]`);
        if (!row) return;
        e.preventDefault();
        row.focus();
    };

    const cancelOnEsc = (e: KeyboardEvent<HTMLElement>) => {
        if (e.key !== 'Escape') return;
        e.preventDefault();
        e.stopPropagation();
        setConfirming(false);
        e.currentTarget.closest<HTMLElement>('[data-message-id]')?.focus();
    };

    // Keys on the focused message: the same actions as its hover toolbar.
    const onRowKey = (e: KeyboardEvent<HTMLDivElement>) => {
        if (e.target !== e.currentTarget || !live || phone || e.metaKey || e.ctrlKey || e.altKey)
            return;
        const row = e.currentTarget;
        const act = (fn: () => void) => {
            e.preventDefault();
            e.stopPropagation();
            fn();
        };
        if (matches(e, keymap.msgReply.keys[0]!)) return act(() => actions.reply(m));
        if (actions.thread && !m.threadId && matches(e, keymap.msgThread.keys[0]!))
            return act(() => actions.thread?.(m));
        if (mine && !isAction && matches(e, keymap.msgEdit.keys[0]!))
            return act(() => actions.edit(m));
        if (canReact && matches(e, keymap.msgReact.keys[0]!))
            return act(() => {
                const trigger = row.querySelector<HTMLElement>('[data-react]');
                trigger?.focus();
                trigger?.dispatchEvent(
                    new globalThis.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
                );
            });
        if (m.content && matches(e, keymap.msgCopy.keys[0]!))
            return act(
                () =>
                    void navigator.clipboard
                        ?.writeText(decodeMentions(m.content ?? '', label))
                        .then(() => flash(t.copied, 'success')),
            );
        if (canDelete && keymap.msgDelete.keys.some((k) => e.key === k.key))
            return act(() => (e.shiftKey ? removeFrom(row) : setConfirming(true)));
    };

    const reply = m.replyTo && (
        <div className="truncate text-dim">
            ↪{' '}
            <span
                className={cn(
                    'petal-content',
                    nameColor(m.replyTo.authorId ?? '', m.replyTo.authorId === meId),
                )}
            >
                {displayName(m.replyTo.authorId, m.replyTo.authorName)}
            </span>{' '}
            {m.replyTo.content !== null ? (
                <Content>{preview(m.replyTo.content)}</Content>
            ) : (
                <em>{t.deleted}</em>
            )}
        </div>
    );
    const details = (
        <>
            {m.deletedAt ? (
                <em className="text-dim">{t.deleted}</em>
            ) : (
                m.content && (
                    <Markdown meId={meId} displayName={label}>
                        {m.content}
                    </Markdown>
                )
            )}
            {m.editedAt && !m.deletedAt && <span className="text-dim"> {t.edited}</span>}
            {m.attachments.map((a, i) => {
                const image = a.mime.startsWith('image/');
                const view = () => viewer.set({ scope: viewerScope(m), attachmentId: a.id });
                const chip = (
                    <>
                        <span aria-hidden className="text-accent">
                            ▣
                        </span>
                        <span className="petal-content truncate">{a.name}</span>
                        <span>· {fileSize(a.size)}</span>
                    </>
                );
                const chipClass =
                    'inline-flex max-w-full gap-[1ch] rounded-[4px] border border-line px-[1ch] text-dim outline-none hover:border-accent hover:text-fg focus-visible:border-accent';
                return (
                    <div key={a.id} className={cn((i > 0 || m.content) && 'mt-1')}>
                        {image && showPreviews ? (
                            <button
                                type="button"
                                aria-label={t.view(a.name)}
                                title={`${a.name} · ${fileSize(a.size)}`}
                                onClick={view}
                                className="block max-w-[min(480px,100%)] rounded-box outline-none focus-visible:ring-2 focus-visible:ring-accent"
                            >
                                {/* The cap sits on the button: a percentage on the image alone resolves against the button's own shrink-wrapped width. */}
                                <img
                                    src={actions.open(a.url)}
                                    alt={a.name}
                                    loading="lazy"
                                    className="petal-content h-auto max-h-[300px] max-w-full animate-fade-in rounded-box border border-line object-contain hover:border-accent"
                                />
                            </button>
                        ) : image ? (
                            <button
                                type="button"
                                aria-label={t.view(a.name)}
                                onClick={view}
                                className={chipClass}
                            >
                                {chip}
                            </button>
                        ) : (
                            <a
                                href={actions.open(a.url)}
                                target="_blank"
                                rel="noreferrer noopener"
                                className={chipClass}
                            >
                                {chip}
                            </a>
                        )}
                    </div>
                );
            })}
            {m.reactions.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-[1ch]">
                    {m.reactions.map((r) => (
                        <ReactionChip
                            key={r.emoji}
                            reaction={r}
                            meId={meId}
                            disabled={!canReact}
                            nameOf={label}
                            onToggle={() => actions.react(m, r.emoji)}
                        />
                    ))}
                </div>
            )}
            {m.thread && actions.thread && !m.deletedAt && (
                <button
                    type="button"
                    onClick={() => actions.thread?.(m)}
                    className="mt-1 flex items-center gap-[1ch] text-dim outline-none hover:text-fg focus-visible:text-accent"
                >
                    <span aria-hidden className="text-accent">
                        ↳
                    </span>
                    <span className="text-accent">{plural(m.thread.replyCount, s.replies)}</span>
                    <span>
                        <Content>
                            {list(m.thread.participantIds.map((id) => displayName(id, s.someone)))}
                        </Content>{' '}
                        · {ago(m.thread.lastReplyAt)}
                    </span>
                </button>
            )}
            {m.failed && (
                <div className="flex flex-wrap gap-[2ch] text-err">
                    <span>
                        <Icon name="cross" /> {m.failed}
                    </span>
                    <Button variant="ghost" onClick={() => actions.retry(m)}>
                        {strings.common.retry}
                    </Button>
                    <Button variant="ghost" onClick={() => actions.discard(m)}>
                        {t.discard}
                    </Button>
                </div>
            )}
        </>
    );
    const action = isAction && (
        <span className="italic">
            <span className="text-dim">* </span>
            {layout === 'inline' && (
                <>
                    <span className={cn('petal-content', color)}>{name}</span>{' '}
                </>
            )}
            <Content>{decodeMentions(m.content!.slice(4), label)}</Content>
        </span>
    );
    const more = phone && live && !selecting && actions.sheet && (
        <RowMore
            label={t.actions}
            onOpen={() => actions.sheet?.(m)}
            className="absolute -top-3 right-[2ch] z-10 border border-line bg-bg px-[1ch] hover:bg-bg-2"
        />
    );
    const toolbar = live && !phone && (
        <div
            className={cn(
                'absolute top-0 right-[2ch] flex items-center gap-[0.5ch] bg-bg-2 px-[0.5ch]',
                // An open menu takes focus and the pointer out of the row; the toolbar must stay as its anchor.
                confirming || picking
                    ? 'flex'
                    : 'hidden group-focus-within:flex group-hover:flex has-[[aria-expanded=true]]:flex',
            )}
        >
            {confirming ? (
                <>
                    <span className="text-err">{t.confirmDelete}</span>
                    <Button
                        variant="danger"
                        autoFocus
                        onClick={(e) => removeFrom(e.currentTarget)}
                        onKeyDown={cancelOnEsc}
                    >
                        {t.yes}
                    </Button>
                    <Button
                        variant="ghost"
                        onClick={() => setConfirming(false)}
                        onKeyDown={cancelOnEsc}
                    >
                        {t.no}
                    </Button>
                </>
            ) : (
                <>
                    <Tooltip content={t.reply}>
                        <IconButton label={t.reply} onClick={() => actions.reply(m)}>
                            ↩
                        </IconButton>
                    </Tooltip>
                    {actions.thread && !m.threadId && (
                        <Tooltip content={t.replyInThread}>
                            <IconButton label={t.replyInThread} onClick={() => actions.thread?.(m)}>
                                ↳
                            </IconButton>
                        </Tooltip>
                    )}
                    {canReact && (
                        <Popover open={picking} onOpenChange={setPicking}>
                            <Menu>
                                <PopoverAnchor asChild>
                                    <span className="inline-flex">
                                        <Tooltip content={t.react}>
                                            <MenuTrigger asChild>
                                                <IconButton label={t.react} data-react="">
                                                    +
                                                </IconButton>
                                            </MenuTrigger>
                                        </Tooltip>
                                    </span>
                                </PopoverAnchor>
                                <MenuGrid onCloseAutoFocus={backToRow}>
                                    <QuickReactions
                                        onPick={react}
                                        onMore={() => {
                                            openingPicker.current = true;
                                            setPicking(true);
                                        }}
                                    />
                                </MenuGrid>
                            </Menu>
                            <PopoverContent
                                align="end"
                                label={strings.chat.emoji.label}
                                className="p-0"
                                onCloseAutoFocus={backToRow}
                            >
                                <EmojiPicker
                                    onPick={(emoji) => {
                                        react(emoji);
                                        setPicking(false);
                                    }}
                                />
                            </PopoverContent>
                        </Popover>
                    )}
                    {mine && !isAction && (
                        <Tooltip content={strings.common.edit}>
                            <IconButton label={strings.common.edit} onClick={() => actions.edit(m)}>
                                ✎
                            </IconButton>
                        </Tooltip>
                    )}
                    {canDelete && (
                        <Tooltip content={t.deleteHint}>
                            <IconButton
                                label={strings.common.delete}
                                onClick={onDelete}
                                className="hover:text-err"
                            >
                                <Icon name="cross" />
                            </IconButton>
                        </Tooltip>
                    )}
                </>
            )}
        </div>
    );
    const stamp = (
        <span className="text-dim tabular-nums" title={new Date(m.createdAt).toLocaleString()}>
            {time(m.createdAt)}
        </span>
    );
    const line = cn(
        'group relative border-l-2 border-transparent outline-none hover:bg-bg-2 focus-visible:border-accent focus-visible:bg-bg-2',
        mentionsMe && 'border-accent bg-accent/10',
        sent && 'animate-send-in',
        m.pending && 'opacity-60',
        phone &&
            (selecting ? 'bg-select' : 'select-none [-webkit-touch-callout:none] active:bg-bg-2'),
    );

    if (layout === 'inline') {
        return (
            <div
                {...press}
                data-message-id={m.id}
                tabIndex={-1}
                onKeyDown={onRowKey}
                data-mention={mentionsMe || undefined}
                className={cn(
                    line,
                    'mt-[calc(var(--msg-gap)/2)] grid grid-cols-[6ch_minmax(0,1fr)] gap-x-[1ch] px-[2ch]',
                )}
            >
                {stamp}
                <div className="min-w-0">
                    {reply}
                    {action || (
                        <>
                            <span className="float-left mr-[1ch]">
                                <UserName
                                    userId={m.authorId}
                                    className={color}
                                    title={m.authorName}
                                >
                                    {name}
                                </UserName>
                                <span className="text-dim">:</span>
                            </span>
                            {details}
                        </>
                    )}
                </div>
                {toolbar}
                {more}
            </div>
        );
    }

    return (
        <div
            {...press}
            data-message-id={m.id}
            tabIndex={-1}
            onKeyDown={onRowKey}
            data-mention={mentionsMe || undefined}
            className={cn(
                line,
                // Phones show the time beside the author instead of a column on every line.
                phone
                    ? 'py-0.5 pr-[2ch] pl-[1ch]'
                    : 'grid grid-cols-[minmax(0,1fr)_6ch] gap-x-[1ch] pr-[2ch] pl-[1ch]',
            )}
        >
            <div className="min-w-0">
                {reply}
                {action || details}
            </div>
            {!phone && (
                <span
                    className={cn(
                        'text-right',
                        layout !== 'tree' &&
                            'petal-reveal opacity-0 group-focus-within:opacity-100 group-hover:opacity-100',
                    )}
                >
                    {stamp}
                </span>
            )}
            {toolbar}
            {more}
        </div>
    );
});
