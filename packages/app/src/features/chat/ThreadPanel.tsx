import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { plural, strings } from '@petal/strings';
import { CloseKey, IconButton } from '@petal/ui';
import { threadQuery } from '#app/lib/messages';
import { useServices } from '#app/lib/services';
import type { ChatTarget } from '#app/lib/target';
import { ResizablePanel } from '#app/features/shell/ResizablePanel';
import { useEscape } from '#app/features/shell/useEscape';
import { Composer } from './Composer';
import { ImageViewer } from './ImageViewer';
import { MessageList } from './MessageList';
import { useConversation } from './useConversation';
import { PeopleProvider } from '#app/features/profile/UserName';
import { Content } from '#app/lib/rich';
import { targetLabel } from '#app/lib/target';
import { PHONE } from '#app/lib/media';

const s = strings.chat;

export function ThreadPanel({
    target,
    rootId,
    onClose,
}: {
    target: ChatTarget;
    rootId: string;
    onClose(): void;
}) {
    const { api } = useServices();
    const chat = useConversation(target, rootId);
    const { data } = useQuery(threadQuery(api, rootId));
    const replies = data?.root?.thread && plural(data.root.thread.replyCount, s.replies);
    useEscape(onClose);
    // Opened from a message (T, or its thread button): straight to the reply box, the way R goes to the
    // composer. Phones skip it, since focusing would pop the keyboard over the thread.
    useEffect(() => {
        if (window.matchMedia?.(PHONE).matches) return;
        if (!document.activeElement?.closest('[data-message-id]')) return;
        document
            .querySelector<HTMLElement>(`textarea[aria-label="${s.composer.replyInThread}"]`)
            ?.focus();
    }, [rootId]);

    return (
        <ResizablePanel
            id="thread"
            side="right"
            label={s.thread.label}
            defaultWidth="min(56ch, 40vw)"
            min={300}
            max={900}
            className="border-l border-line"
            bodyClassName="flex flex-col"
            header={
                <>
                    <span className="min-w-0 flex-1 truncate">
                        <span className="text-accent">↳</span> {s.thread.title}
                        {replies && <span className="text-dim"> · {replies}</span>}
                    </span>
                    <IconButton label={s.thread.close} onClick={onClose} className="-mr-[1ch]">
                        <CloseKey>{s.thread.closeKey}</CloseKey>
                    </IconButton>
                </>
            }
            onClose={onClose}
            title={
                <>
                    <span className="text-accent">↳</span> {s.thread.title}
                </>
            }
            subtitle={
                <>
                    <Content>{targetLabel(target)}</Content>
                    {replies && <> · {replies}</>}
                </>
            }
        >
            <PeopleProvider people={target.members}>
                <MessageList
                    key={`list-${rootId}`}
                    target={target}
                    scope={chat.scope}
                    meId={chat.me.id}
                    displayName={chat.displayName}
                    actions={chat.actions}
                    lastReadId={null}
                />
            </PeopleProvider>
            <ImageViewer scope={chat.scope} displayName={chat.displayName} />
            {data?.root?.deletedAt ? (
                <p className="border-t border-line px-[2ch] py-2 text-dim">
                    {s.thread.rootDeleted}
                </p>
            ) : (
                <Composer
                    key={`composer-${rootId}`}
                    {...chat.composerProps(data)}
                    registerFileDrop={() => {}}
                />
            )}
        </ResizablePanel>
    );
}
