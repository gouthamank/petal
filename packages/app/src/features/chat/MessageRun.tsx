import { useState } from 'react';
import { Avatar, cn, nameColor } from '@petal/ui';
import type { ChatMessage } from '#app/lib/messages';
import type { MessageLayout } from '#app/lib/prefs';
import { useServices } from '#app/lib/services';
import { time } from './format';
import { MessageLine, type LineActions } from './MessageLine';
import { UserName } from '#app/features/profile/UserName';

export interface RunProps {
    messages: ChatMessage[];
    layout: Exclude<MessageLayout, 'inline'>;
    meId: string;
    permissions: number;
    displayName(userId: string | null, fallback: string): string;
    showPreviews: boolean;
    actions: LineActions;
    phone?: boolean;
}

export function MessageRun({ messages, layout, ...line }: RunProps) {
    const { api } = useServices();
    const first = messages[0]!;
    const mine = first.authorId === line.meId;
    const [sent] = useState(() => !!first.pending && mine);
    const enter = sent ? 'animate-send-in' : 'animate-slide-in';
    const name = line.displayName(first.authorId, first.authorName);
    const color = nameColor(first.authorId ?? first.authorName, mine);
    const author = (
        <UserName
            userId={first.authorId}
            className={cn('font-bold', color)}
            title={first.authorName}
        >
            {name}
        </UserName>
    );
    const stamp = <span className="text-dim">{time(first.createdAt)}</span>;
    const lines = messages.map((m, i) => (
        <MessageLine
            key={m.clientKey ?? m.id}
            message={m}
            layout={layout}
            enter={!(sent && i === 0)}
            {...line}
        />
    ));

    if (layout === 'grouped') {
        return (
            <div
                className={cn(
                    'mt-[var(--msg-gap)] grid grid-cols-[36px_minmax(0,1fr)] gap-x-[1ch] pl-[2ch]',
                    enter,
                )}
            >
                <Avatar
                    name={name}
                    src={api.assetUrl(first.authorImage)}
                    size={36}
                    className={cn('mt-0.5 text-[15px]', !first.authorImage && color)}
                />
                <div className="min-w-0">
                    <div className="flex items-baseline gap-[1ch] pl-[1ch]">
                        {author}
                        {stamp}
                    </div>
                    {lines}
                </div>
            </div>
        );
    }

    if (layout === 'boxed') {
        return (
            <div
                className={cn(
                    'relative mx-[2ch] mt-[calc(var(--msg-gap)+0.5rem)] mb-1 rounded-[4px] border border-line pt-2.5 pb-1 has-[[data-mention]]:border-accent',
                    enter,
                )}
            >
                <span className="absolute -top-[0.8em] left-[1ch] bg-bg px-[0.5ch]">
                    {author} {stamp}
                </span>
                {lines}
            </div>
        );
    }

    return (
        <div className={cn('mt-[var(--msg-gap)] pl-[2ch]', enter)}>
            <div className="flex items-baseline gap-[1ch]">
                {author}
                {line.phone && stamp}
            </div>
            <div className="ml-[0.5ch] border-l border-line has-[[data-mention]]:border-accent">
                {lines}
            </div>
        </div>
    );
}
