import { useState } from 'react';
import { useParams } from '@tanstack/react-router';
import { cn, IconButton, Tooltip } from '@petal/ui';
import { voice } from '../../voice/store';
import { inspectorOpen } from '../../voice/ui';
import { ChatView } from '../chat/ChatView';
import { Inspector } from '../voice/Inspector';
import { VoiceStage } from '../voice/VoiceStage';
import { MemberList } from './MemberList';
import { useServer } from './useServer';

export function ChannelPage() {
    const { channels } = useServer();
    const { channelId } = useParams({ from: '/app/servers/$serverId/$channelId' });
    const channel = channels.find((c) => c.id === channelId);
    const [showMembers, setShowMembers] = useState(true);
    const inspecting = inspectorOpen.use();
    const v = voice.use();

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
                        <VoiceStage channel={channel} />
                    )}
                </div>
            </div>
            {inspecting && v.status !== 'idle' ? <Inspector /> : showMembers && <MemberList />}
        </div>
    );
}
