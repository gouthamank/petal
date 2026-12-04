import { useEffect, useLayoutEffect, useRef, useState, type ClipboardEvent } from 'react';
import type { Member } from '@petal/protocol';
import { strings } from '@petal/strings';
import { ActionSheet, cn, Icon, IconButton } from '@petal/ui';
import { errorMessage } from '#app/lib/errors';
import type { ChatMessage } from '#app/lib/messages';
import { decodeMentions, encodeMentions, mentionQuery } from '#app/lib/mentions';
import { Content, named, rich } from '#app/lib/rich';
import { useServices } from '#app/lib/services';
import { emitAck, type PetalSocket } from '#app/lib/socket';
import { can } from '#app/lib/permissions';
import { flash } from '#app/lib/status';
import { targetLabel, type ChatTarget } from '#app/lib/target';
import { CommandPicker } from './CommandPicker';
import { findCommand, matchCommands } from './commands';
import { plainText } from './format';
import { openOverlay } from '#app/lib/overlays';
import { FormatBar } from './FormatBar';
import { apply, format, type Format } from './formatting';
import { MentionPicker } from './MentionPicker';
import { useComposerKeys } from './useComposerKeys';
import { UploadChips, useUploads } from './useUploads';
import { readDraft, saveDraft } from '#app/lib/drafts';
import { NO_KEYS, PHONE, useMediaQuery } from '#app/lib/media';
import { useRealtime } from '#app/lib/realtime';

const TYPING_INTERVAL_MS = 3000;
const s = strings.chat.composer;
const access = strings.servers.access;
const keyHint = (text: string) => <span className="text-fg">{text}</span>;

export interface ComposerProps {
    target: ChatTarget;
    threadId: string | null;
    meId: string;
    members: Member[];
    socket: PetalSocket | null;
    replyTo: ChatMessage | null;
    editing: ChatMessage | null;
    displayName(userId: string | null, fallback: string): string;
    onSend(content: string, attachmentIds: string[]): void;
    onEditSave(message: ChatMessage, content: string): void;
    onEditLast(): void;
    onCancel(): void;
    registerFileDrop(fn: (files: File[]) => void): void;
}

export function Composer({
    target,
    threadId,
    meId,
    members,
    socket,
    replyTo,
    editing,
    displayName,
    onSend,
    onEditSave,
    onEditLast,
    onCancel,
    registerFileDrop,
}: ComposerProps) {
    const services = useServices();
    const offline = useRealtime().state === 'offline';
    const touch = useMediaQuery(NO_KEYS);
    const phone = useMediaQuery(PHONE);
    const [value, setValue] = useState(() => readDraft(target.channelId, threadId));
    const [sel, setSel] = useState(0);
    const [caret, setCaret] = useState(0);
    const [selecting, setSelecting] = useState(false);
    const [adding, setAdding] = useState(false);
    const [mentionSel, setMentionSel] = useState(0);
    const [mentionDismissed, setMentionDismissed] = useState(false);
    const input = useRef<HTMLTextAreaElement>(null);
    const fileInput = useRef<HTMLInputElement>(null);
    const lastTyping = useRef(0);
    const pendingCaret = useRef<number | [number, number] | null>(null);
    const canSend = can(target.permissions, 'sendMessages');
    const canAttach = canSend && can(target.permissions, 'attachFiles');
    const matches = matchCommands(value, target);
    const current = Math.min(sel, Math.max(0, matches.length - 1));
    const { uploads, addFiles, retry, remove, clear, uploading, waiting } = useUploads({
        channelId: target.channelId,
        canAttach,
        offline,
        registerFileDrop,
    });
    const label = (id: string) => displayName(id, strings.chat.unknownUser);
    const labelRef = useRef(label);
    labelRef.current = label;
    const mention = !matches.length && !mentionDismissed ? mentionQuery(value, caret) : null;
    const q = mention?.query.toLowerCase() ?? '';
    const mentionMatches = mention
        ? members
              .filter((m) => m.userId !== meId)
              .filter((m) => m.name.toLowerCase().includes(q) || m.username.includes(q))
              .sort(
                  (a, b) =>
                      Number(!a.name.toLowerCase().startsWith(q)) -
                      Number(!b.name.toLowerCase().startsWith(q)),
              )
              .slice(0, 8)
        : [];
    const currentMention = Math.min(mentionSel, Math.max(0, mentionMatches.length - 1));

    const insertMention = (m: Member) => {
        if (!mention) return;
        const text = `${value.slice(0, mention.start)}@${m.name} ${value.slice(caret)}`;
        const at = mention.start + m.name.length + 2;
        setValue(text);
        setCaret(at);
        setMentionSel(0);
        pendingCaret.current = at;
    };

    useLayoutEffect(() => {
        if (pendingCaret.current === null) return;
        const [from, to] =
            typeof pendingCaret.current === 'number'
                ? [pendingCaret.current, pendingCaret.current]
                : pendingCaret.current;
        input.current?.setSelectionRange(from, to);
        pendingCaret.current = null;
    });

    useEffect(() => {
        if (!editing) saveDraft(target.channelId, threadId, value);
    }, [value, editing, target.channelId, threadId]);

    useEffect(() => {
        if (editing) {
            setValue(decodeMentions(editing.content ?? '', labelRef.current));
            requestAnimationFrame(() => {
                input.current?.focus();
                input.current?.setSelectionRange(
                    input.current.value.length,
                    input.current.value.length,
                );
            });
        }
    }, [editing]);

    useEffect(() => {
        if (replyTo) input.current?.focus();
    }, [replyTo]);

    useEffect(() => {
        const el = input.current;
        if (!el) return;
        el.style.height = 'auto';
        el.style.height = `${Math.min(el.scrollHeight, window.innerHeight * 0.4)}px`;
    }, [value]);

    const reset = () => {
        setValue('');
        clear();
        setSel(0);
    };

    const submit = async () => {
        const text = value.trim();
        if (editing) {
            const encoded = encodeMentions(text, members);
            if (encoded && encoded !== editing.content) onEditSave(editing, encoded);
            onCancel();
            reset();
            return;
        }
        const command = text.startsWith('/') ? findCommand(text, target) : null;
        if (command) {
            reset();
            try {
                await command.command.run({
                    args: command.args,
                    target,
                    services,
                    socket,
                    send: (content) => onSend(encodeMentions(content, members), []),
                });
            } catch (err) {
                flash(errorMessage(err), 'error');
            }
            return;
        }
        if (
            text.startsWith('/') &&
            !text.startsWith('//') &&
            text.split(/\s/)[0]!.length > 1 &&
            !uploads.length
        ) {
            flash(named(s.unknownCommand, { name: text.split(/\s/)[0]! }), 'error');
            return;
        }
        const ids = uploads.flatMap((u) => (u.attachment ? [u.attachment.id] : []));
        if (!text && !ids.length) return;
        onSend(encodeMentions(text.startsWith('//') ? text.slice(1) : text, members), ids);
        reset();
    };

    const applyFormat = (kind: Format) => {
        const el = input.current;
        if (!el) return;
        const edit = format(kind, el.value, el.selectionStart, el.selectionEnd);
        el.setSelectionRange(edit.from, edit.to);
        // execCommand keeps the edit on the native undo stack; jsdom and some browsers lack it.
        const done = document.execCommand?.(
            edit.insert ? 'insertText' : 'delete',
            false,
            edit.insert,
        );
        if (done) el.setSelectionRange(...edit.selection);
        else {
            onChange(apply(el.value, edit), edit.selection[1]);
            pendingCaret.current = edit.selection;
        }
    };

    const onKeyDown = useComposerKeys({
        applyFormat,
        mentionMatches,
        currentMention,
        setMentionSel,
        insertMention,
        setMentionDismissed,
        matches,
        current,
        setSel,
        value,
        target,
        setValue,
        uploading,
        submit,
        editing,
        replyTo,
        onCancel,
        reset,
        input,
        onEditLast,
    });

    const onChange = (next: string, at: number) => {
        setValue(next);
        setCaret(at);
        setSel(0);
        setMentionSel(0);
        setMentionDismissed(false);
        if (
            next &&
            !next.startsWith('/') &&
            !editing &&
            socket &&
            Date.now() - lastTyping.current > TYPING_INTERVAL_MS
        ) {
            lastTyping.current = Date.now();
            void emitAck(socket, 'typing', { channelId: target.channelId });
        }
    };

    const onPaste = (e: ClipboardEvent) => {
        const files = Array.from(e.clipboardData.files);
        if (files.length) {
            e.preventDefault();
            addFiles(files);
        }
    };

    return (
        <div data-region="composer" className="group/composer relative px-[2ch] pb-2">
            {matches.length > 0 && (
                <CommandPicker
                    matches={matches}
                    current={current}
                    touch={touch}
                    onPick={(name, focus) => {
                        setValue(`${name} `);
                        if (focus) input.current?.focus();
                    }}
                />
            )}
            {mentionMatches.length > 0 && (
                <MentionPicker
                    matches={mentionMatches}
                    current={currentMention}
                    touch={touch}
                    onPick={insertMention}
                />
            )}
            {(replyTo || editing) && (
                <div className="flex animate-fade-in gap-[1ch] px-[1ch] text-dim">
                    {editing ? (
                        <span className="text-accent">✎ {s.editing}</span>
                    ) : (
                        <span className="min-w-0 truncate">
                            <span className="text-accent">↪</span>{' '}
                            {rich(replyTo!.content ? s.replyingToText : s.replyingTo, {
                                name: (
                                    <span className="petal-content text-fg">
                                        {displayName(replyTo!.authorId, replyTo!.authorName)}
                                    </span>
                                ),
                                text: (
                                    <Content>
                                        {plainText(decodeMentions(replyTo!.content ?? '', label))}
                                    </Content>
                                ),
                            })}
                        </span>
                    )}
                    {touch ? (
                        <IconButton
                            label={strings.common.cancel}
                            onClick={() => {
                                onCancel();
                                if (editing) reset();
                            }}
                            className="-my-2 ml-auto h-[40px] w-[40px] shrink-0"
                        >
                            <Icon name="cross" large />
                        </IconButton>
                    ) : (
                        <span className="ml-auto shrink-0">{s.escCancel}</span>
                    )}
                </div>
            )}
            {uploads.length > 0 && (
                <UploadChips
                    uploads={uploads}
                    offline={offline}
                    onRetry={retry}
                    onRemove={remove}
                />
            )}
            {phone && selecting && <FormatBar onFormat={applyFormat} />}
            <div className="flex items-end gap-[1ch]">
                {phone && canSend && (
                    <IconButton
                        label={s.add}
                        onClick={() => setAdding(true)}
                        className="h-[44px] w-[44px] shrink-0 text-lg"
                    >
                        +
                    </IconButton>
                )}
                {phone && (
                    <ActionSheet
                        open={adding}
                        onOpenChange={setAdding}
                        title={s.add}
                        groups={[
                            [
                                ...(canAttach
                                    ? [
                                          {
                                              key: 'attach',
                                              icon: '▣',
                                              label: s.attach,
                                              onSelect: () => fileInput.current?.click(),
                                          },
                                      ]
                                    : []),
                                {
                                    key: 'formatting',
                                    icon: <span className="font-bold normal-case">B</span>,
                                    label: s.formattingHelp,
                                    onSelect: () => openOverlay('formatting'),
                                },
                            ],
                        ]}
                    />
                )}
                <div
                    className={cn(
                        'flex min-w-0 flex-1 items-start gap-[1ch] rounded-box border px-[1ch] transition-colors focus-within:border-accent',
                        phone ? 'min-h-[44px] py-[9px]' : 'py-1.5',
                        editing ? 'border-accent' : 'border-line',
                    )}
                >
                    <span className="font-bold text-accent">{editing ? '✎' : '›'}</span>
                    <textarea
                        ref={input}
                        data-composer={threadId ? undefined : ''}
                        data-region-default=""
                        rows={1}
                        value={value}
                        aria-label={threadId ? s.replyInThread : s.messageLabel(target.name)}
                        placeholder={
                            !canSend
                                ? access.cannotSend
                                : threadId
                                  ? s.replyInThread
                                  : s.placeholder(targetLabel(target))
                        }
                        disabled={!canSend && !editing}
                        onChange={(e) => onChange(e.target.value, e.target.selectionStart)}
                        onSelect={(e) => {
                            const el = e.currentTarget;
                            setCaret(el.selectionStart);
                            setSelecting(el.selectionStart !== el.selectionEnd);
                        }}
                        onBlur={() => setSelecting(false)}
                        onKeyDown={onKeyDown}
                        onPaste={onPaste}
                        className="min-h-[1.55em] flex-1 resize-none bg-transparent caret-accent outline-none placeholder:text-dim"
                    />
                    {canAttach && !phone && (
                        <IconButton label={s.attach} onClick={() => fileInput.current?.click()}>
                            <span aria-hidden>+&nbsp;</span>
                            {s.file}
                        </IconButton>
                    )}
                    <input
                        ref={fileInput}
                        type="file"
                        multiple
                        className="hidden"
                        onChange={(e) => {
                            addFiles(Array.from(e.target.files ?? []));
                            e.target.value = '';
                        }}
                    />
                </div>
                {phone && (value.trim() || uploads.some((u) => u.attachment)) && (
                    <button
                        type="button"
                        aria-label={editing ? strings.common.save : s.send}
                        disabled={uploading}
                        // Keeps focus in the box, so the keyboard stays up for the next message.
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => void submit()}
                        className="grid h-[44px] w-[44px] shrink-0 animate-fade-in place-items-center rounded-box bg-accent text-lg text-accent-ink hover:brightness-110 outline-none focus-visible:ring-2 focus-visible:ring-fg disabled:opacity-50"
                    >
                        {editing ? <Icon name="check" large /> : <span aria-hidden>↑</span>}
                    </button>
                )}
            </div>
            {offline ? (
                <div role="status" className="truncate px-[0.5ch] pt-1 text-warn">
                    {strings.shell.offline.composer}
                </div>
            ) : touch ? (
                uploading && (
                    <div className="px-[0.5ch] pt-1 text-dim">
                        {waiting ? s.waiting : s.uploading}
                    </div>
                )
            ) : (
                <div className="flex justify-between gap-[2ch] px-[0.5ch] pt-1 whitespace-nowrap text-dim">
                    {/* Hidden, not removed, so the row keeps its height as focus comes and goes. */}
                    <span className="invisible min-w-0 truncate group-focus-within/composer:visible">
                        {rich(s.footer, {
                            slash: keyHint('/'),
                            up: keyHint('↑'),
                            newline: keyHint(s.shiftEnter),
                        })}
                    </span>
                    {uploading ? (
                        <span className="shrink-0">{waiting ? s.waiting : s.uploading}</span>
                    ) : (
                        <button
                            type="button"
                            onClick={() => openOverlay('keys')}
                            className="shrink-0 outline-none hover:text-fg focus-visible:text-accent"
                        >
                            {rich(s.help, { key: keyHint('?') })}
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}
