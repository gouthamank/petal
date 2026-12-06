import { useCallback, useMemo, useState } from 'react';
import { strings } from '@petal/strings';
import { errorMessage } from '#app/lib/errors';
import {
    discardMessage,
    markDeleted,
    sendMessage,
    setReactions,
    upsertMessage,
    type ChannelMessages,
    type ChatMessage,
    type Scope,
} from '#app/lib/messages';
import { useRealtime } from '#app/lib/realtime';
import { useServices } from '#app/lib/services';
import { flash } from '#app/lib/status';
import type { ChatTarget } from '#app/lib/target';
import { useMe } from '#app/features/shell/useMe';
import type { ComposerProps } from './Composer';
import type { LineActions } from './MessageLine';
import { emitAck } from '#app/lib/socket';

export function useConversation(
    target: ChatTarget,
    threadId: string | null,
    openThread?: (m: ChatMessage) => void,
) {
    const { api, queryClient: qc } = useServices();
    const { socket } = useRealtime();
    const me = useMe();
    const { channelId, members } = target;
    const scope = useMemo<Scope>(() => ({ channelId, threadId }), [channelId, threadId]);
    const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
    const [editing, setEditing] = useState<ChatMessage | null>(null);

    const names = useMemo(() => new Map(members.map((m) => [m.userId, m.name])), [members]);
    const displayName = useCallback(
        (userId: string | null, fallback: string) => (userId && names.get(userId)) || fallback,
        [names],
    );

    const actions = useMemo<LineActions>(
        () => ({
            reply: (m) => {
                setEditing(null);
                setReplyTo(m);
            },
            edit: (m) => {
                setReplyTo(null);
                setEditing(m);
            },
            remove: async (m) => {
                if (!socket) return;
                const res = await emitAck(socket, 'message:delete', { messageId: m.id });
                if (res.ok) markDeleted(qc, m, m.id);
                else flash(errorMessage(res.error), 'error');
            },
            react: async (m, emoji) => {
                if (!socket) return;
                const res = await emitAck(socket, 'reaction:toggle', { messageId: m.id, emoji });
                if (res.ok) setReactions(qc, m, m.id, res.data);
                else flash(errorMessage(res.error), 'error');
            },
            retry: (m) => {
                if (socket && m.draft) void sendMessage(socket, qc, me, m.draft, m.replyTo, m.id);
            },
            discard: (m) => discardMessage(qc, m, m.id),
            open: (url) => api.assetUrl(url) ?? url,
            thread: openThread,
        }),
        [socket, qc, me, api, openThread],
    );

    const onSend = (content: string, attachmentIds: string[]) => {
        if (!socket) return flash(strings.chat.notConnected, 'error');
        const reply = replyTo;
        setReplyTo(null);
        void sendMessage(
            socket,
            qc,
            me,
            { channelId, threadId, content, attachmentIds, replyToId: reply?.id ?? null },
            reply
                ? {
                      id: reply.id,
                      authorId: reply.authorId,
                      authorName: reply.authorName,
                      content: reply.content?.slice(0, 140) ?? null,
                  }
                : null,
        );
    };

    const onEditSave = async (m: ChatMessage, content: string) => {
        if (!socket) return;
        upsertMessage(qc, { ...m, content, editedAt: new Date().toISOString() });
        const res = await emitAck(socket, 'message:edit', { messageId: m.id, content });
        if (res.ok) upsertMessage(qc, res.data);
        else {
            upsertMessage(qc, m);
            flash(errorMessage(res.error), 'error');
        }
    };

    const onEditLast = (list: ChatMessage[]) => {
        const mine = list.findLast(
            (m) =>
                m.authorId === me.id &&
                !m.deletedAt &&
                !m.pending &&
                !m.failed &&
                !m.content?.startsWith('/me '),
        );
        if (mine) setEditing(mine);
    };

    const cancel = () => {
        setReplyTo(null);
        setEditing(null);
    };

    return {
        me,
        socket,
        scope,
        replyTo,
        editing,
        displayName,
        actions,
        onSend,
        onEditSave: (m: ChatMessage, c: string) => void onEditSave(m, c),
        onEditLast: (data?: ChannelMessages) => onEditLast(data?.messages ?? []),
        cancel,
        // Everything a Composer needs except how it receives dropped files.
        composerProps: (data?: ChannelMessages): Omit<ComposerProps, 'registerFileDrop'> => ({
            target,
            threadId,
            meId: me.id,
            members,
            socket,
            replyTo,
            editing,
            displayName,
            onSend,
            onEditSave: (m, c) => void onEditSave(m, c),
            onEditLast: () => onEditLast(data?.messages ?? []),
            onCancel: cancel,
        }),
    };
}
