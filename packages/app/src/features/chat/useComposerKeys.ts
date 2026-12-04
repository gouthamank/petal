import type { KeyboardEvent, RefObject } from 'react';
import type { Member } from '@petal/protocol';
import type { ChatMessage } from '#app/lib/messages';
import type { ChatTarget } from '#app/lib/target';
import { findCommand, type matchCommands } from './commands';
import { formatForKey, type Format } from './formatting';

export interface ComposerKeys {
    applyFormat(kind: Format): void;
    mentionMatches: Member[];
    currentMention: number;
    setMentionSel(index: number): void;
    insertMention(member: Member): void;
    setMentionDismissed(dismissed: boolean): void;
    matches: ReturnType<typeof matchCommands>;
    current: number;
    setSel(index: number): void;
    value: string;
    target: ChatTarget;
    setValue(value: string): void;
    uploading: boolean;
    submit(): Promise<void>;
    editing: ChatMessage | null;
    replyTo: ChatMessage | null;
    onCancel(): void;
    reset(): void;
    input: RefObject<HTMLTextAreaElement | null>;
    onEditLast(): void;
}

// Format shortcuts, then the open picker, then send, cancel and edit-last.
export function useComposerKeys(keys: ComposerKeys) {
    return (e: KeyboardEvent<HTMLTextAreaElement>) => {
        const {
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
        } = keys;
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
}
