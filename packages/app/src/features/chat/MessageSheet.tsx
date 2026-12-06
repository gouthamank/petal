import { useState } from 'react';
import { strings } from '@petal/strings';
import { ActionSheet, Button, cn, Dialog, DialogFooter, Icon, nameColor, Sheet } from '@petal/ui';
import { decodeMentions } from '#app/lib/mentions';
import type { ChatMessage } from '#app/lib/messages';
import { can } from '#app/lib/permissions';
import { Content } from '#app/lib/rich';
import { flash } from '#app/lib/status';
import { plainText, quickReactions, rememberReaction } from './format';
import { EmojiPicker } from './EmojiPicker';
import { prefs } from '#app/lib/prefs';
import type { LineActions } from './MessageLine';
import { selectMessageText } from './selectText';

const s = strings.chat;
const t = s.message;

// What hover and the toolbar offer on desktop, for a message that was long-pressed.
export function MessageSheet({
    message: m,
    onClose,
    meId,
    permissions,
    displayName,
    actions,
}: {
    message: ChatMessage | null;
    onClose(): void;
    meId: string;
    permissions: number;
    displayName(userId: string | null, fallback: string): string;
    actions: LineActions;
}) {
    const [deleting, setDeleting] = useState<ChatMessage | null>(null);
    const [picking, setPicking] = useState<ChatMessage | null>(null);
    const recent = prefs.use().recentReactions;
    const react = (msg: ChatMessage, emoji: string) => {
        rememberReaction(emoji);
        actions.react(msg, emoji);
    };
    const label = (id: string) => displayName(id, s.unknownUser);
    const text = (msg: ChatMessage) => decodeMentions(msg.content ?? '', label);

    const sheet =
        m &&
        (() => {
            const mine = m.authorId === meId;
            const isAction = !!m.content?.startsWith('/me ');
            const reacted = new Set(
                m.reactions.filter((r) => r.userIds.includes(meId)).map((r) => r.emoji),
            );
            return (
                <ActionSheet
                    open
                    onOpenChange={(open) => !open && onClose()}
                    title={
                        <span className="block font-normal">
                            <span className="flex items-baseline gap-[1ch]">
                                <b
                                    className={cn(
                                        'petal-content',
                                        nameColor(m.authorId ?? m.authorName, mine),
                                    )}
                                >
                                    {displayName(m.authorId, m.authorName)}
                                </b>
                                <span className="text-[0.9em] text-dim">
                                    {new Date(m.createdAt).toLocaleString(undefined, {
                                        dateStyle: 'medium',
                                        timeStyle: 'short',
                                    })}
                                </span>
                            </span>
                            {m.content && (
                                <span className="petal-content block truncate text-[0.9em] text-dim">
                                    {plainText(text(m))}
                                </span>
                            )}
                        </span>
                    }
                    groups={[
                        [
                            {
                                key: 'reply',
                                icon: '↩',
                                label: t.reply,
                                onSelect: () => actions.reply(m),
                            },
                            ...(actions.thread && !m.threadId
                                ? [
                                      {
                                          key: 'thread',
                                          icon: '↳',
                                          label: t.replyInThread,
                                          onSelect: () => actions.thread?.(m),
                                      },
                                  ]
                                : []),
                            ...(m.content
                                ? [
                                      {
                                          key: 'copy',
                                          icon: '❐',
                                          label: t.copy,
                                          onSelect: () =>
                                              void navigator.clipboard
                                                  ?.writeText(text(m))
                                                  .then(() => flash(t.copied, 'success')),
                                      },
                                      {
                                          key: 'select',
                                          icon: <Icon name="select" />,
                                          label: t.selectText,
                                          onSelect: () => selectMessageText(m.id),
                                      },
                                  ]
                                : []),
                            ...(mine && !isAction
                                ? [
                                      {
                                          key: 'edit',
                                          icon: '✎',
                                          label: strings.common.edit,
                                          onSelect: () => actions.edit(m),
                                      },
                                  ]
                                : []),
                        ],
                        mine || can(permissions, 'manageMessages')
                            ? [
                                  {
                                      key: 'delete',
                                      icon: <Icon name="cross" />,
                                      tone: 'danger' as const,
                                      label: strings.common.delete,
                                      onSelect: () => setDeleting(m),
                                  },
                              ]
                            : [],
                    ]}
                >
                    {can(permissions, 'addReactions') && (
                        <div className="flex justify-between border-y border-line px-[1ch] py-2">
                            {quickReactions(recent).map((emoji) => (
                                <button
                                    key={emoji}
                                    type="button"
                                    aria-label={t.reactWith(emoji)}
                                    aria-pressed={reacted.has(emoji)}
                                    onClick={() => {
                                        // Taking a reaction back isn't picking it, so it doesn't count as recent.
                                        if (reacted.has(emoji)) actions.react(m, emoji);
                                        else react(m, emoji);
                                        onClose();
                                    }}
                                    className={cn(
                                        'grid h-[44px] w-[40px] place-items-center rounded-box text-xl outline-none hover:bg-bg-2 active:bg-select focus-visible:bg-select',
                                        reacted.has(emoji) && 'bg-select',
                                    )}
                                >
                                    {emoji}
                                </button>
                            ))}
                            <button
                                type="button"
                                aria-label={t.moreReactions}
                                onClick={() => {
                                    setPicking(m);
                                    onClose();
                                }}
                                className="grid h-[44px] w-[40px] place-items-center rounded-box text-xl text-dim outline-none hover:bg-bg-2 active:bg-select focus-visible:bg-select"
                            >
                                ⋯
                            </button>
                        </div>
                    )}
                </ActionSheet>
            );
        })();

    return (
        <>
            {sheet}
            <Sheet
                open={!!picking}
                onOpenChange={(open) => !open && setPicking(null)}
                title={strings.chat.emoji.label}
            >
                <EmojiPicker
                    className="h-[60dvh] w-full"
                    onPick={(emoji) => {
                        if (picking) react(picking, emoji);
                        setPicking(null);
                    }}
                />
            </Sheet>
            <Dialog
                open={!!deleting}
                onOpenChange={(open) => !open && setDeleting(null)}
                title={t.deleteTitle}
                description={
                    deleting?.content ? <Content>{plainText(text(deleting))}</Content> : undefined
                }
            >
                <DialogFooter>
                    <Button variant="ghost" onClick={() => setDeleting(null)}>
                        {strings.common.cancel}
                    </Button>
                    <Button
                        variant="danger"
                        onClick={() => {
                            if (deleting) actions.remove(deleting);
                            setDeleting(null);
                        }}
                    >
                        {strings.common.delete}
                    </Button>
                </DialogFooter>
            </Dialog>
        </>
    );
}
