import {
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
    type ClipboardEvent,
    type KeyboardEvent,
    type ReactNode,
} from 'react';
import type { Attachment, Member } from '@petal/protocol';
import { strings } from '@petal/strings';
import { ActionSheet, Avatar, cn, Icon, IconButton, Spinner } from '@petal/ui';
import { ApiError } from '#app/lib/api';
import { errorMessage } from '#app/lib/errors';
import type { ChatMessage } from '#app/lib/messages';
import { decodeMentions, encodeMentions, mentionQuery } from '#app/lib/mentions';
import { Content, named, rich } from '#app/lib/rich';
import { useServices } from '#app/lib/services';
import { emitAck, type PetalSocket } from '#app/lib/socket';
import { can } from '#app/lib/permissions';
import { flash } from '#app/lib/status';
import { targetLabel, type ChatTarget } from '#app/lib/target';
import { findCommand, matchCommands } from './commands';
import { fileSize, plainText } from './format';
import { openOverlay } from '#app/lib/overlays';
import { apply, format, formatForKey, type Format } from './formatting';
import { readDraft, saveDraft } from '#app/lib/drafts';
import { NO_KEYS, PHONE, useMediaQuery } from '#app/lib/media';
import { useRealtime } from '#app/lib/realtime';

const TYPING_INTERVAL_MS = 3000;
const s = strings.chat.composer;
const access = strings.servers.access;
const keyHint = (text: string) => <span className="text-fg">{text}</span>;

interface Upload {
    key: string;
    file: File;
    attachment?: Attachment;
    error?: string;
    // Added while offline; starts once the connection is back.
    waiting?: boolean;
}

const BAR: Array<{ kind: Format; glyph: ReactNode; label: string }> = [
    { kind: 'bold', glyph: 'B', label: strings.chat.formatting.rows.bold.label },
    { kind: 'italic', glyph: 'I', label: strings.chat.formatting.rows.italic.label },
    { kind: 'strike', glyph: 'S', label: strings.chat.formatting.rows.strike.label },
    { kind: 'code', glyph: '`', label: strings.chat.formatting.rows.code.label },
    { kind: 'link', glyph: <Icon name="link" />, label: strings.chat.formatting.rows.link.label },
    { kind: 'quote', glyph: '>', label: strings.chat.formatting.rows.quote.label },
];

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
    const [uploads, setUploads] = useState<Upload[]>([]);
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
    const uploading = uploads.some((u) => !u.attachment && !u.error);
    const waiting = uploads.some((u) => u.waiting);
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

    const patchUpload = (key: string, patch: Partial<Upload>) =>
        setUploads((u) => u.map((x) => (x.key === key ? { ...x, ...patch } : x)));

    const startUpload = (key: string, file: File) => {
        patchUpload(key, { waiting: false, error: undefined });
        const form = new FormData();
        form.append('file', file);
        services.api
            .post<Attachment>(`/api/channels/${target.channelId}/attachments`, form)
            .then((attachment) => patchUpload(key, { attachment }))
            .catch((err: unknown) =>
                // A dropped network surfaces as the browser's own wording, which differs per browser.
                patchUpload(key, {
                    error: err instanceof ApiError ? errorMessage(err) : s.uploadFailed,
                }),
            );
    };

    const addFiles = (files: File[]) => {
        if (!canAttach) return flash(access.cannotAttach, 'error');
        for (const file of files) {
            const key = `${file.name}-${file.size}-${Math.random()}`;
            setUploads((u) => [...u, { key, file, waiting: offline }]);
            if (!offline) startUpload(key, file);
        }
    };

    useEffect(() => {
        if (offline) return;
        for (const u of uploads) if (u.waiting) startUpload(u.key, u.file);
        // Only the connection coming back should start held uploads.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [offline]);

    useEffect(() => {
        registerFileDrop(addFiles);
    });

    const reset = () => {
        setValue('');
        setUploads([]);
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

    const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
        const kind = formatForKey(e);
        if (kind) {
            e.preventDefault();
            applyFormat(kind);
            return;
        }
        if (mentionMatches.length) {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                const step = e.key === 'ArrowDown' ? 1 : mentionMatches.length - 1;
                setMentionSel((currentMention + step) % mentionMatches.length);
                return;
            }
            if (e.key === 'Tab' || e.key === 'Enter') {
                e.preventDefault();
                insertMention(mentionMatches[currentMention]!);
                return;
            }
            if (e.key === 'Escape') {
                e.preventDefault();
                setMentionDismissed(true);
                return;
            }
        }
        if (matches.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            setSel((current + (e.key === 'ArrowDown' ? 1 : matches.length - 1)) % matches.length);
            return;
        }
        if (
            matches.length &&
            (e.key === 'Tab' || (e.key === 'Enter' && !findCommand(value, target)))
        ) {
            e.preventDefault();
            setValue(`${matches[current]!.name} `);
            return;
        }
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            if (!uploading) void submit();
            return;
        }
        if (e.key === 'Escape') {
            if (editing || replyTo) {
                e.preventDefault();
                onCancel();
                if (editing) reset();
            } else {
                input.current?.blur();
            }
            return;
        }
        if (e.key === 'ArrowUp' && !value && !editing) {
            e.preventDefault();
            onEditLast();
        }
    };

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
        <div className="group/composer relative px-[2ch] pb-2">
            {matches.length > 0 && (
                <ul
                    role="listbox"
                    aria-label={s.commands}
                    className="absolute right-[2ch] bottom-full left-[2ch] mb-1 animate-drop rounded-box border border-line bg-bg-2 py-1"
                >
                    {matches.map((c, i) => (
                        <li
                            key={c.name}
                            role="option"
                            aria-selected={i === current}
                            onMouseDown={(e) => {
                                e.preventDefault();
                                setValue(`${c.name} `);
                                input.current?.focus();
                            }}
                            onTouchEnd={(e) => {
                                e.preventDefault();
                                setValue(`${c.name} `);
                            }}
                            className={cn(
                                'grid cursor-default grid-cols-[2ch_18ch_1fr] px-[1ch]',
                                touch
                                    ? 'min-h-[44px] items-center hover:bg-bg-2 active:bg-select'
                                    : i === current && 'bg-select',
                            )}
                        >
                            <span className="text-accent">
                                {!touch && i === current ? '›' : ''}
                            </span>
                            <span className="text-accent">{c.usage}</span>
                            <span className="truncate text-dim">{c.hint}</span>
                        </li>
                    ))}
                    {!touch && (
                        <li className="border-t border-line px-[1ch] pt-1 text-dim">
                            {rich(s.commandKeys, { arrows: '↑↓' })}
                        </li>
                    )}
                </ul>
            )}
            {mentionMatches.length > 0 && (
                <ul
                    role="listbox"
                    aria-label={s.mentions}
                    className="absolute right-[2ch] bottom-full left-[2ch] mb-1 animate-drop rounded-box border border-line bg-bg-2 py-1"
                >
                    {mentionMatches.map((m, i) => (
                        <li
                            key={m.userId}
                            role="option"
                            aria-selected={i === currentMention}
                            onMouseDown={(e) => {
                                e.preventDefault();
                                insertMention(m);
                            }}
                            // Ending the touch here keeps focus in the box, so the keyboard stays up.
                            onTouchEnd={(e) => {
                                e.preventDefault();
                                insertMention(m);
                            }}
                            className={cn(
                                'flex cursor-default gap-[1ch] px-[1ch]',
                                touch
                                    ? 'min-h-[44px] items-center gap-[1.5ch] hover:bg-bg-2 active:bg-select'
                                    : i === currentMention && 'bg-select',
                                touch && i === currentMention && 'bg-select',
                            )}
                        >
                            {touch ? (
                                <>
                                    <span aria-hidden className="contents">
                                        <Avatar
                                            name={m.name}
                                            src={services.api.assetUrl(m.image)}
                                            size={28}
                                        />
                                    </span>
                                    <span className="min-w-0 leading-tight">
                                        <span className="petal-content block truncate text-fg">
                                            {m.name}
                                        </span>
                                        <span className="petal-content block truncate text-[0.9em] text-dim">
                                            @{m.username}
                                        </span>
                                    </span>
                                </>
                            ) : (
                                <>
                                    <span className="w-[1ch] text-accent">
                                        {i === currentMention ? '›' : ''}
                                    </span>
                                    <span className="petal-content text-accent">@{m.name}</span>
                                    <span className="petal-content ml-auto truncate text-dim">
                                        @{m.username}
                                    </span>
                                </>
                            )}
                        </li>
                    ))}
                    {!touch && (
                        <li className="border-t border-line px-[1ch] pt-1 text-dim">
                            {rich(s.mentionKeys, { arrows: '↑↓' })}
                        </li>
                    )}
                </ul>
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
                            ✕
                        </IconButton>
                    ) : (
                        <span className="ml-auto shrink-0">{s.escCancel}</span>
                    )}
                </div>
            )}
            {uploads.length > 0 && (
                <div className="flex flex-wrap gap-[1ch] px-[1ch] pb-1">
                    {uploads.map((u) => (
                        <span
                            key={u.key}
                            className={cn(
                                'inline-flex max-w-[40ch] animate-slide-in gap-[1ch] rounded-[4px] border px-[1ch]',
                                u.error ? 'border-err/60 text-err' : 'border-line text-dim',
                            )}
                        >
                            {u.attachment ? (
                                <span className="text-accent">▣</span>
                            ) : u.error ? (
                                <Icon name="cross" />
                            ) : u.waiting ? (
                                <span aria-hidden>…</span>
                            ) : (
                                <Spinner />
                            )}
                            <span className="petal-content truncate">{u.file.name}</span>
                            <span className="shrink-0">
                                {u.error ?? (u.waiting ? s.waiting : fileSize(u.file.size))}
                            </span>
                            {u.error && !offline && (
                                <button
                                    type="button"
                                    aria-label={s.retryFile(u.file.name)}
                                    onClick={() => startUpload(u.key, u.file)}
                                    className="shrink-0 text-fg underline outline-none hover:text-accent focus-visible:text-accent"
                                >
                                    {strings.common.retry}
                                </button>
                            )}
                            <button
                                type="button"
                                aria-label={s.removeFile(u.file.name)}
                                onClick={() => {
                                    setUploads((list) => list.filter((x) => x.key !== u.key));
                                    if (u.attachment) {
                                        services.api
                                            .delete(`/api/attachments/${u.attachment.id}`)
                                            .catch(() => {});
                                    }
                                }}
                                className="hover:text-fg"
                            >
                                ×
                            </button>
                        </span>
                    ))}
                </div>
            )}
            {phone && selecting && (
                <div
                    role="toolbar"
                    aria-label={s.formatBar}
                    className="mb-1.5 flex animate-rise gap-1 overflow-x-auto"
                >
                    {BAR.map((b) => (
                        <button
                            key={b.kind}
                            type="button"
                            aria-label={b.label}
                            // Keeps the selection and the keyboard; a focus change would drop both.
                            onPointerDown={(e) => e.preventDefault()}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => applyFormat(b.kind)}
                            className={cn(
                                'grid h-[40px] min-w-[44px] place-items-center rounded-box border border-line text-fg normal-case outline-none hover:bg-bg-2 active:bg-select',
                                b.kind === 'bold' && 'font-bold',
                                b.kind === 'italic' && 'italic',
                                b.kind === 'strike' && 'line-through',
                            )}
                        >
                            {b.glyph}
                        </button>
                    ))}
                </div>
            )}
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
