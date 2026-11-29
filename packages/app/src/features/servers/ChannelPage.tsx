import { useState } from 'react';
import { useParams } from '@tanstack/react-router';
import { cn, IconButton, Tooltip } from '@petal/ui';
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
                    <div className="flex flex-1 flex-col justify-end gap-1 overflow-y-auto px-[2ch] py-3">
                        <p className="text-center text-dim">
                            ── this is the start of {glyph}
                            {channel.name} in {server.name} ──
                        </p>
                        <p className="text-center text-dim">
                            {channel.type === 'text'
                                ? 'messages arrive in the next phase.'
                                : 'voice and video arrive in a later phase.'}
                        </p>
                    </div>
                    <div className="px-[2ch] pt-1 pb-2">
                        <div className="flex gap-[1ch] rounded-box border border-dashed border-line px-[1ch] py-1.5 text-dim">
                            <span className="font-bold text-accent">›</span>
                            message {glyph}
                            {channel.name}
                        </div>
                        <div className="flex justify-between px-[0.5ch] pt-1 text-dim">
                            <span>
                                <span className="text-fg">ctrl+k</span> jump ·{' '}
                                <span className="text-fg">alt+↑↓</span> channels
                            </span>
                            <span>
                                <span className="text-fg">?</span> keys
                            </span>
                        </div>
                    </div>
                </div>
            </div>
            {showMembers && <MemberList />}
        </div>
    );
}
