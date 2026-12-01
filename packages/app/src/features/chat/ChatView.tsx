import { useEffect, useRef, useState, type DragEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { strings } from '@petal/strings';
import { cn } from '@petal/ui';
import { onNudge } from '#app/lib/ephemeral';
import { messagesQuery, type ChatMessage } from '#app/lib/messages';
import { noteRead } from '#app/lib/reads';
import { useRealtime } from '#app/lib/realtime';
import { useServices } from '#app/lib/services';
import type { ChatTarget } from '#app/lib/target';
import { Composer } from './Composer';
import { ImageViewer } from './ImageViewer';
import { MessageList } from './MessageList';
import { TypingLine } from './TypingLine';
import { useConversation } from './useConversation';
import { PeopleProvider } from '#app/features/profile/UserName';
import { emitAck } from '#app/lib/socket';

const SHAKE: Keyframe[] = [
    { transform: 'translate(0)' },
    { transform: 'translate(-1ch, 2px)' },
    { transform: 'translate(1ch, -2px)' },
    { transform: 'translate(-0.6ch, 1px)' },
    { transform: 'translate(0.6ch, -1px)' },
    { transform: 'translate(0)' },
];

export function ChatView({
    target,
    readId,
    openThread,
}: {
    target: ChatTarget;
    readId: string | null | undefined;
    openThread?(m: ChatMessage): void;
}) {
    const { api, queryClient: qc } = useServices();
    const { state } = useRealtime();
    const { channelId } = target;
    const chat = useConversation(target, null, openThread);
    const { socket } = chat;
    const [dragging, setDragging] = useState(false);
    const [lastReadId, setLastReadId] = useState(readId);
    useEffect(() => {
        if (lastReadId === undefined && readId !== undefined) setLastReadId(readId);
    }, [readId, lastReadId]);
    const root = useRef<HTMLDivElement>(null);
    const dropFiles = useRef<(files: File[]) => void>(() => {});
    useEffect(
        () =>
            onNudge((id) => {
                if (id === channelId)
                    root.current?.animate?.(SHAKE, { duration: 450, easing: 'linear' });
            }),
        [channelId],
    );

    const { data } = useQuery(messagesQuery(api, channelId));
    const lastId = data?.messages.findLast((m) => !m.pending && !m.failed)?.id;

    useEffect(() => {
        if (!lastId || !socket || state !== 'online' || lastReadId === undefined) return;
        const mark = () => {
            if (document.visibilityState !== 'visible') return;
            noteRead(qc, channelId, lastId);
            void emitAck(socket, 'channel:read', { channelId, messageId: lastId });
        };
        const t = setTimeout(mark, 400);
        document.addEventListener('visibilitychange', mark);
        return () => {
            clearTimeout(t);
            document.removeEventListener('visibilitychange', mark);
        };
    }, [lastId, socket, state, channelId, qc, lastReadId]);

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
            <PeopleProvider people={target.members}>
                <MessageList
                    target={target}
                    scope={chat.scope}
                    meId={chat.me.id}
                    displayName={chat.displayName}
                    actions={chat.actions}
                    lastReadId={lastReadId ?? null}
                />
            </PeopleProvider>
            {state === 'offline' ? (
                <div className="h-[1.55em] animate-fade-in px-[2ch] text-warn" role="status">
                    {strings.shell.offline.composer}
                </div>
            ) : (
                <TypingLine channelId={channelId} />
            )}
            <ImageViewer scope={chat.scope} displayName={chat.displayName} />
            <Composer
                target={target}
                threadId={null}
                meId={chat.me.id}
                members={target.members}
                socket={socket}
                replyTo={chat.replyTo}
                editing={chat.editing}
                displayName={chat.displayName}
                onSend={chat.onSend}
                onEditSave={chat.onEditSave}
                onEditLast={() => chat.onEditLast(data)}
                onCancel={chat.cancel}
                registerFileDrop={(fn) => (dropFiles.current = fn)}
            />
            <div
                className={cn(
                    'pointer-events-none absolute inset-2 hidden items-center justify-center rounded-box border border-dashed border-accent bg-bg/80 text-accent',
                    dragging && 'flex animate-fade-in',
                )}
            >
                {strings.chat.dropFiles}
            </div>
        </div>
    );
}
