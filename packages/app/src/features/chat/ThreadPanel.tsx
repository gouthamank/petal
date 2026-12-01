import { useQuery } from '@tanstack/react-query';
import { plural, strings } from '@petal/strings';
import { CloseKey, IconButton } from '@petal/ui';
import { threadQuery } from '#app/lib/messages';
import { useServices } from '#app/lib/services';
import type { ChatTarget } from '#app/lib/target';
import { ResizablePanel } from '#app/features/shell/ResizablePanel';
import { Composer } from './Composer';
import { ImageViewer } from './ImageViewer';
import { MessageList } from './MessageList';
import { useConversation } from './useConversation';
import { PeopleProvider } from '#app/features/profile/UserName';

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

    return (
        <ResizablePanel
            id="thread"
            side="right"
            label={s.thread.label}
            defaultWidth="min(56ch, 45%)"
            min={300}
            max={900}
            className="animate-slide-in border-l border-line"
            bodyClassName="flex flex-col"
        >
            <div className="flex items-center justify-between border-b border-line px-[1ch] py-1.5">
                <span>
                    <span className="text-accent">↳</span> {s.thread.title}
                    {data?.root?.thread && (
                        <span className="text-dim">
                            {' '}
                            · {plural(data.root.thread.replyCount, s.replies)}
                        </span>
                    )}
                </span>
                <IconButton label={s.thread.close} onClick={onClose}>
                    <CloseKey>{s.thread.closeKey}</CloseKey>
                </IconButton>
            </div>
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
                    target={target}
                    threadId={rootId}
                    meId={chat.me.id}
                    members={target.members}
                    socket={chat.socket}
                    replyTo={chat.replyTo}
                    editing={chat.editing}
                    displayName={chat.displayName}
                    onSend={chat.onSend}
                    onEditSave={chat.onEditSave}
                    onEditLast={() => chat.onEditLast(data)}
                    onCancel={chat.cancel}
                    registerFileDrop={() => {}}
                />
            )}
        </ResizablePanel>
    );
}
