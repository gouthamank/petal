import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { Channel } from '@petal/protocol';
import { cn } from '@petal/ui';
import { nudges } from '../../lib/ephemeral';
import { errorMessage } from '../../lib/errors';
import {
    discardMessage,
    markDeleted,
    messagesKey,
    messagesQuery,
    sendMessage,
    setReactions,
    upsertMessage,
    type ChannelMessages,
    type ChatMessage,
} from '../../lib/messages';
import { membersQuery } from '../../lib/queries';
import { noteRead, readsQuery } from '../../lib/reads';
import { useRealtime } from '../../lib/realtime';
import { useServices } from '../../lib/services';
import { flash } from '../../lib/status';
import { useServer } from '../servers/useServer';
import { useMe } from '../shell/useMe';
import { Composer } from './Composer';
import { ImageViewer } from './ImageViewer';
import type { LineActions } from './MessageLine';
import { MessageList } from './MessageList';
import { TypingLine } from './TypingLine';

const SHAKE: Keyframe[] = [
    { transform: 'translate(0)' },
    { transform: 'translate(-1ch, 2px)' },
    { transform: 'translate(1ch, -2px)' },
    { transform: 'translate(-0.6ch, 1px)' },
    { transform: 'translate(0.6ch, -1px)' },
    { transform: 'translate(0)' },
];

export function ChatView({ channel }: { channel: Channel }) {
    const { api, queryClient: qc } = useServices();
    const { socket, state } = useRealtime();
    const { role, server } = useServer();
    const me = useMe();
    const members = useQuery(membersQuery(api, server.id)).data;
    const reads = useQuery(readsQuery(api, server.id)).data;
    const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
    const [editing, setEditing] = useState<ChatMessage | null>(null);
    const [dragging, setDragging] = useState(false);
    const [lastReadId, setLastReadId] = useState<string | null | undefined>(() =>
        reads ? (reads.find((r) => r.channelId === channel.id)?.lastReadId ?? null) : undefined,
    );
    useEffect(() => {
        if (lastReadId === undefined && reads) {
            setLastReadId(reads.find((r) => r.channelId === channel.id)?.lastReadId ?? null);
        }
    }, [reads, lastReadId, channel.id]);
    const root = useRef<HTMLDivElement>(null);
    const dropFiles = useRef<(files: File[]) => void>(() => {});
    const nudge = nudges.use();

    const names = useMemo(
        () => new Map(members?.map((m) => [m.userId, m.nickname ?? m.name])),
        [members],
    );
    const displayName = useCallback(
        (userId: string | null, fallback: string) => (userId && names.get(userId)) || fallback,
        [names],
    );

    useEffect(() => {
        if (nudge?.channelId === channel.id)
            root.current?.animate?.(SHAKE, { duration: 450, easing: 'linear' });
    }, [nudge, channel.id]);

    const { data } = useQuery(messagesQuery(api, channel.id));
    const lastId = data?.messages.findLast((m) => !m.pending && !m.failed)?.id;

    useEffect(() => {
        if (!lastId || !socket || state !== 'online' || lastReadId === undefined) return;
        const mark = () => {
            if (document.visibilityState !== 'visible') return;
            noteRead(qc, channel.id, lastId);
            void socket.emitWithAck('channel:read', { channelId: channel.id, messageId: lastId });
        };
        const t = setTimeout(mark, 400);
        document.addEventListener('visibilitychange', mark);
        return () => {
            clearTimeout(t);
            document.removeEventListener('visibilitychange', mark);
        };
    }, [lastId, socket, state, channel.id, qc, lastReadId]);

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
                const res = await socket.emitWithAck('message:delete', { messageId: m.id });
                if (res.ok) markDeleted(qc, channel.id, m.id);
                else flash(res.error.message.toLowerCase(), 'error');
            },
            react: async (m, emoji) => {
                if (!socket) return;
                const res = await socket.emitWithAck('reaction:toggle', { messageId: m.id, emoji });
                if (res.ok) setReactions(qc, channel.id, m.id, res.data);
                else flash(res.error.message.toLowerCase(), 'error');
            },
            retry: (m) => {
                if (socket && m.draft) void sendMessage(socket, qc, me, m.draft, m.replyTo, m.id);
            },
            discard: (m) => discardMessage(qc, channel.id, m.id),
            open: (url) => api.assetUrl(url) ?? url,
        }),
        [socket, qc, channel.id, me, api],
    );

    const onSend = (content: string, attachmentIds: string[]) => {
        if (!socket) return flash('not connected yet', 'error');
        const reply = replyTo;
        setReplyTo(null);
        void sendMessage(
            socket,
            qc,
            me,
            { channelId: channel.id, content, attachmentIds, replyToId: reply?.id ?? null },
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
        const res = await socket.emitWithAck('message:edit', { messageId: m.id, content });
        if (res.ok) upsertMessage(qc, res.data);
        else {
            upsertMessage(qc, m);
            flash(errorMessage(res.error), 'error');
        }
    };

    const onEditLast = () => {
        const list = qc.getQueryData<ChannelMessages>(messagesKey(channel.id))?.messages ?? [];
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

    const onDrop = (e: DragEvent) => {
        e.preventDefault();
        setDragging(false);
        const files = Array.from(e.dataTransfer.files);
        if (files.length) dropFiles.current(files);
    };

    return (
        <div
            ref={root}
            className="relative flex min-h-0 flex-1 flex-col"
            onDragOver={(e) => {
                if (e.dataTransfer.types.includes('Files')) {
                    e.preventDefault();
                    setDragging(true);
                }
            }}
            onDragLeave={(e) => {
                if (e.currentTarget === e.target) setDragging(false);
            }}
            onDrop={onDrop}
        >
            <MessageList
                channel={channel}
                meId={me.id}
                role={role}
                displayName={displayName}
                actions={actions}
                lastReadId={lastReadId ?? null}
            />
            <TypingLine channelId={channel.id} />
            <ImageViewer channelId={channel.id} displayName={displayName} />
            <Composer
                channel={channel}
                role={role}
                meId={me.id}
                members={members ?? []}
                socket={socket}
                replyTo={replyTo}
                editing={editing}
                displayName={displayName}
                onSend={onSend}
                onEditSave={(m, c) => void onEditSave(m, c)}
                onEditLast={onEditLast}
                onCancel={() => {
                    setReplyTo(null);
                    setEditing(null);
                }}
                registerFileDrop={(fn) => (dropFiles.current = fn)}
            />
            <div
                className={cn(
                    'pointer-events-none absolute inset-2 hidden items-center justify-center rounded-box border border-dashed border-accent bg-bg/80 text-accent',
                    dragging && 'flex animate-fade-in',
                )}
            >
                drop files to attach
            </div>
        </div>
    );
}
