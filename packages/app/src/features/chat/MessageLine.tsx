import { memo, useState, type MouseEvent } from 'react';
import { can, type MemberRole } from '@petal/protocol';
import {
    Button,
    cn,
    IconButton,
    Menu,
    MenuGrid,
    MenuGridItem,
    MenuTrigger,
    nameColor,
    Tooltip,
} from '@petal/ui';
import type { ChatMessage } from '#app/lib/messages';
import { ago, fileSize, plainText, QUICK_REACTIONS, time } from './format';
import { decodeMentions } from '#app/lib/mentions';
import { viewer, viewerScope } from '#app/lib/viewer';
import { Markdown } from './Markdown';

export interface LineActions {
    reply(m: ChatMessage): void;
    edit(m: ChatMessage): void;
    remove(m: ChatMessage): void;
    react(m: ChatMessage, emoji: string): void;
    retry(m: ChatMessage): void;
    discard(m: ChatMessage): void;
    open(url: string): string;
    thread?(m: ChatMessage): void;
}

export interface MessageLineProps {
    message: ChatMessage;
    cont: boolean;
    meId: string;
    role: MemberRole | null;
    displayName(userId: string | null, fallback: string): string;
    showPreviews: boolean;
    actions: LineActions;
}

export const MessageLine = memo(function MessageLine({
    message: m,
    cont,
    meId,
    role,
    displayName,
    showPreviews,
    actions,
}: MessageLineProps) {
    const [confirming, setConfirming] = useState(false);
    const mine = m.authorId === meId;
    const name = displayName(m.authorId, m.authorName);
    const color = nameColor(m.authorId ?? m.authorName, mine);
    const isAction = !!m.content?.startsWith('/me ') && !m.deletedAt;
    const live = !m.pending && !m.failed && !m.deletedAt;
    const canDelete = mine || (!!role && can(role, 'message:manage'));
    const mentionsMe = !mine && !m.deletedAt && m.mentions.includes(meId);
    const label = (id: string) => displayName(id, 'unknown');
    const preview = (text: string) => plainText(decodeMentions(text, label));

    const onDelete = (e: MouseEvent) => {
        if (e.shiftKey) actions.remove(m);
        else setConfirming(true);
    };

    return (
        <div
            data-message-id={m.id}
            className={cn(
                'group relative grid grid-cols-[6ch_14ch_minmax(0,1fr)] gap-x-[1ch] border-l-2 border-transparent px-[2ch] hover:bg-bg-2',
                mentionsMe && 'border-accent bg-accent/10',
                !cont && 'mt-1',
                m.pending && 'opacity-60',
            )}
        >
            <span className="text-dim" title={new Date(m.createdAt).toLocaleString()}>
                {cont ? '' : time(m.createdAt)}
            </span>
            {isAction ? (
                <span className="col-span-2 min-w-0 italic">
                    <span className="text-dim">* </span>
                    <span className={color}>{name}</span>{' '}
                    {decodeMentions(m.content!.slice(4), label)}
                </span>
            ) : (
                <>
                    <span
                        className={cn('truncate text-right', color, cont && 'invisible')}
                        title={m.authorName}
                    >
                        {name}
                    </span>
                    <div className="min-w-0">
                        {m.replyTo && (
                            <div className="truncate text-dim">
                                ↪{' '}
                                <span
                                    className={nameColor(
                                        m.replyTo.authorId ?? '',
                                        m.replyTo.authorId === meId,
                                    )}
                                >
                                    {displayName(m.replyTo.authorId, m.replyTo.authorName)}
                                </span>{' '}
                                {m.replyTo.content !== null ? (
                                    preview(m.replyTo.content)
                                ) : (
                                    <em>message deleted</em>
                                )}
                            </div>
                        )}
                        {m.deletedAt ? (
                            <em className="text-dim">message deleted</em>
                        ) : (
                            m.content && (
                                <Markdown meId={meId} displayName={label}>
                                    {m.content}
                                </Markdown>
                            )
                        )}
                        {m.editedAt && !m.deletedAt && <span className="text-dim"> (edited)</span>}
                        {m.attachments.map((a) => (
                            <div key={a.id} className="mt-1">
                                <a
                                    href={actions.open(a.url)}
                                    target="_blank"
                                    rel="noreferrer noopener"
                                    className="inline-flex max-w-full gap-[1ch] rounded-[4px] border border-line px-[1ch] text-dim hover:border-accent hover:text-fg"
                                >
                                    <span className="text-accent">▣</span>
                                    <span className="truncate">{a.name}</span>
                                    <span>· {fileSize(a.size)}</span>
                                </a>
                                {showPreviews && a.mime.startsWith('image/') && (
                                    <button
                                        type="button"
                                        aria-label={`View ${a.name}`}
                                        onClick={() =>
                                            viewer.set({
                                                scope: viewerScope(m),
                                                attachmentId: a.id,
                                            })
                                        }
                                        className="mt-1 block rounded-box outline-none focus-visible:ring-2 focus-visible:ring-accent"
                                    >
                                        <img
                                            src={actions.open(a.url)}
                                            alt={a.name}
                                            loading="lazy"
                                            className="max-h-[300px] max-w-[min(480px,100%)] animate-fade-in rounded-box border border-line object-contain hover:border-accent"
                                        />
                                    </button>
                                )}
                            </div>
                        ))}
                        {m.reactions.length > 0 && (
                            <div className="mt-1 flex flex-wrap gap-[1ch]">
                                {m.reactions.map((r) => {
                                    const reacted = r.userIds.includes(meId);
                                    return (
                                        <button
                                            key={r.emoji}
                                            type="button"
                                            aria-pressed={reacted}
                                            onClick={() => actions.react(m, r.emoji)}
                                            className={cn(
                                                'animate-fade-in rounded-[4px] border px-[0.5ch] outline-none',
                                                reacted
                                                    ? 'border-accent text-accent'
                                                    : 'border-line text-dim hover:text-fg',
                                            )}
                                        >
                                            {r.emoji} {r.userIds.length}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                        {m.thread && actions.thread && !m.deletedAt && (
                            <button
                                type="button"
                                onClick={() => actions.thread?.(m)}
                                className="mt-1 flex items-center gap-[1ch] text-dim outline-none hover:text-fg focus-visible:text-accent"
                            >
                                <span className="text-accent">↳</span>
                                <span className="text-accent">
                                    {m.thread.replyCount}{' '}
                                    {m.thread.replyCount === 1 ? 'reply' : 'replies'}
                                </span>
                                <span>
                                    {m.thread.participantIds
                                        .map((id) => displayName(id, 'someone'))
                                        .join(', ')}{' '}
                                    · {ago(m.thread.lastReplyAt)}
                                </span>
                            </button>
                        )}
                        {m.failed && (
                            <div className="flex flex-wrap gap-[2ch] text-err">
                                <span>✗ {m.failed}</span>
                                <Button variant="ghost" onClick={() => actions.retry(m)}>
                                    retry
                                </Button>
                                <Button variant="ghost" onClick={() => actions.discard(m)}>
                                    discard
                                </Button>
                            </div>
                        )}
                    </div>
                </>
            )}
            {live && (
                <div
                    className={cn(
                        'absolute top-0 right-[2ch] flex items-center gap-[0.5ch] bg-bg-2 px-[0.5ch]',
                        confirming ? 'flex' : 'hidden group-focus-within:flex group-hover:flex',
                    )}
                >
                    {confirming ? (
                        <>
                            <span className="text-err">delete?</span>
                            <Button variant="danger" onClick={() => actions.remove(m)}>
                                yes
                            </Button>
                            <Button variant="ghost" onClick={() => setConfirming(false)}>
                                no
                            </Button>
                        </>
                    ) : (
                        <>
                            <Tooltip content="reply">
                                <IconButton label="Reply" onClick={() => actions.reply(m)}>
                                    ↩
                                </IconButton>
                            </Tooltip>
                            {actions.thread && !m.threadId && (
                                <Tooltip content="reply in thread">
                                    <IconButton
                                        label="Reply in thread"
                                        onClick={() => actions.thread?.(m)}
                                    >
                                        ↳
                                    </IconButton>
                                </Tooltip>
                            )}
                            <Menu>
                                <Tooltip content="react">
                                    <MenuTrigger asChild>
                                        <IconButton label="React">+</IconButton>
                                    </MenuTrigger>
                                </Tooltip>
                                <MenuGrid>
                                    {QUICK_REACTIONS.map((emoji) => (
                                        <MenuGridItem
                                            key={emoji}
                                            label={`React ${emoji}`}
                                            onSelect={() => actions.react(m, emoji)}
                                        >
                                            {emoji}
                                        </MenuGridItem>
                                    ))}
                                </MenuGrid>
                            </Menu>
                            {mine && !isAction && (
                                <Tooltip content="edit">
                                    <IconButton label="Edit" onClick={() => actions.edit(m)}>
                                        ✎
                                    </IconButton>
                                </Tooltip>
                            )}
                            {canDelete && (
                                <Tooltip content="delete (shift-click to skip confirm)">
                                    <IconButton
                                        label="Delete"
                                        onClick={onDelete}
                                        className="hover:text-err"
                                    >
                                        ✗
                                    </IconButton>
                                </Tooltip>
                            )}
                        </>
                    )}
                </div>
            )}
        </div>
    );
});
