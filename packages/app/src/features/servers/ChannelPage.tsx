import { useState } from 'react';
import { useParams } from '@tanstack/react-router';
import { Hash, MessageSquareText, Users, Volume2 } from 'lucide-react';
import { cn, IconButton, Tooltip } from '@petal/ui';
import { MemberList } from './MemberList';
import { useServer } from './useServer';

export function ChannelPage() {
    const { channels, server } = useServer();
    const { channelId } = useParams({ from: '/app/servers/$serverId/$channelId' });
    const channel = channels.find((c) => c.id === channelId);
    const [showMembers, setShowMembers] = useState(true);

    if (!channel) {
        return <div className="m-auto text-sm text-muted">This channel no longer exists.</div>;
    }

    const Icon = channel.type === 'text' ? Hash : Volume2;
    return (
        <div className="flex min-h-0 flex-1">
            <div className="flex min-w-0 flex-1 flex-col">
                <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line px-4">
                    <Icon size={18} className="shrink-0 text-muted" />
                    <h1 className="font-semibold">{channel.name}</h1>
                    {channel.topic && (
                        <>
                            <span className="h-4 w-px bg-line" />
                            <p className="truncate text-sm text-muted">{channel.topic}</p>
                        </>
                    )}
                    <div className="ml-auto">
                        <Tooltip content={showMembers ? 'Hide members' : 'Show members'}>
                            <IconButton
                                label="Toggle member list"
                                onClick={() => setShowMembers((v) => !v)}
                                className={cn(showMembers && 'text-ink')}
                            >
                                <Users size={17} />
                            </IconButton>
                        </Tooltip>
                    </div>
                </header>
                <div className="m-auto flex max-w-sm flex-col items-center gap-3 px-6 text-center">
                    <span className="flex h-14 w-14 items-center justify-center rounded-full bg-accent-soft text-accent">
                        {channel.type === 'text' ? (
                            <MessageSquareText size={24} />
                        ) : (
                            <Volume2 size={24} />
                        )}
                    </span>
                    <h2 className="text-xl font-semibold tracking-tight">
                        {channel.type === 'text' ? `Welcome to #${channel.name}` : channel.name}
                    </h2>
                    <p className="text-sm text-muted">
                        {channel.type === 'text'
                            ? `This is the start of #${channel.name} in ${server.name}. Messages arrive in the next phase.`
                            : 'Voice and video arrive in a later phase.'}
                    </p>
                </div>
            </div>
            {showMembers && <MemberList />}
        </div>
    );
}
