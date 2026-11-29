import { useState } from 'react';
import { useParams } from '@tanstack/react-router';
import { cn, IconButton, Tooltip } from '@petal/ui';
import { ChatView } from '../chat/ChatView';
import { MemberList } from './MemberList';
import { useServer } from './useServer';

export function ChannelPage() {
    const { channels, server } = useServer();
    const { channelId } = useParams({ from: '/app/servers/$serverId/$channelId' });
    const channel = channels.find((c) => c.id === channelId);
    const [showMembers, setShowMembers] = useState(true);

    if (!channel) return <div className="m-auto text-dim">this channel no longer exists.</div>;

    const glyph = channel.type === 'text' ? '#' : '♪';
    return (
        <div className="flex min-h-0 flex-1">
            <div className="flex min-w-0 flex-1 flex-col">
                <header className="flex shrink-0 items-baseline gap-[1ch] border-b border-line px-[2ch] py-1.5 whitespace-nowrap">
                    <span className="font-bold text-accent">{glyph}</span>
                    <h1 className="font-bold">{channel.name}</h1>
                    {channel.topic && <p className="min-w-0 truncate text-dim">{channel.topic}</p>}
                    <div className="ml-auto">
                        <Tooltip content={showMembers ? 'hide members' : 'show members'}>
                            <IconButton
                                label="Toggle member list"
                                onClick={() => setShowMembers((v) => !v)}
                                className={cn(showMembers && 'text-fg')}
                            >
                                members
                            </IconButton>
                        </Tooltip>
                    </div>
                </header>
                <div key={channel.id} className="flex min-h-0 flex-1 animate-fade-in flex-col">
                    {channel.type === 'text' ? (
                        <ChatView channel={channel} />
                    ) : (
                        <div className="m-auto flex flex-col gap-1 px-[2ch] text-center text-dim">
                            <p>
                                ── ♪ {channel.name} in {server.name} ──
                            </p>
                            <p>voice and video arrive in the next phase.</p>
                        </div>
                    )}
                </div>
            </div>
            {showMembers && <MemberList />}
        </div>
    );
}
