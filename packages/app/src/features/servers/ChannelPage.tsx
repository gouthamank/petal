import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { strings } from '@petal/strings';
import { cn, IconButton, Tooltip } from '@petal/ui';
import { membersQuery } from '#app/lib/queries';
import { channelBits } from '#app/lib/permissions';
import { sidePanel, toggleSidePanel } from '#app/lib/panels';
import { readsQuery } from '#app/lib/reads';
import { useServices } from '#app/lib/services';
import type { ChatTarget } from '#app/lib/target';
import { voice } from '#app/voice/store';
import { inspectorOpen } from '#app/voice/ui';
import { ChatView } from '#app/features/chat/ChatView';
import { ThreadPanel } from '#app/features/chat/ThreadPanel';
import { Inspector } from '#app/features/voice/Inspector';
import { VoiceStage } from '#app/features/voice/VoiceStage';
import { SlidePanel } from '#app/features/shell/SlidePanel';
import { PhoneBack } from '#app/features/shell/PhoneBack';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { MemberList } from './MemberList';
import { useServer } from './useServer';

const s = strings.servers.channel;

export function ChannelPage() {
    const { api } = useServices();
    const detail = useServer();
    const { channels, server } = detail;
    const { channelId } = useParams({ from: '/app/servers/$serverId/$channelId' });
    const { thread } = useSearch({ from: '/app/servers/$serverId/$channelId' });
    const navigate = useNavigate({ from: '/servers/$serverId/$channelId' });
    const setThread = (id?: string) =>
        void navigate({ search: id ? { thread: id } : {}, replace: true });
    const channel = channels.find((c) => c.id === channelId);
    const members = useQuery(membersQuery(api, server.id)).data;
    const reads = useQuery(readsQuery(api, server.id)).data;
    const showMembers = sidePanel.use();
    const [topicFor, setTopicFor] = useState<string | null>(null);
    const inspecting = inspectorOpen.use();
    const phone = useMediaQuery(PHONE);
    const v = voice.use();

    if (!channel) return <div className="m-auto text-dim">{s.missing}</div>;

    const glyph = channel.type === 'text' ? '#' : '♪';
    const target: ChatTarget = {
        channelId: channel.id,
        serverId: server.id,
        name: channel.name,
        glyph: '#',
        permissions: channelBits(detail, channel.id),
        members: members ?? [],
    };
    const readId = reads
        ? (reads.find((r) => r.channelId === channel.id)?.lastReadId ?? null)
        : undefined;
    return (
        <div className="flex min-h-0 flex-1">
            <div className="flex min-w-0 flex-1 flex-col">
                <header className="flex shrink-0 items-baseline gap-[1ch] overflow-hidden border-b border-line px-[2ch] py-1.5 whitespace-nowrap">
                    <PhoneBack
                        to={server.name}
                        onBack={() =>
                            void navigate({
                                to: '/servers/$serverId',
                                params: { serverId: server.id },
                            })
                        }
                    />
                    <span className="font-bold text-accent">{glyph}</span>
                    <h1 className="petal-content min-w-0 shrink-0 truncate font-bold max-[640px]:shrink">
                        {channel.name}
                    </h1>
                    {channel.topic && (
                        <button
                            type="button"
                            aria-expanded={topicFor === channel.id}
                            aria-label={s.showTopic}
                            onClick={() => setTopicFor(topicFor === channel.id ? null : channel.id)}
                            className="petal-content min-w-0 flex-1 basis-0 truncate text-left text-dim outline-none hover:text-fg focus-visible:text-accent"
                        >
                            {channel.topic}
                        </button>
                    )}
                    <div className="ml-auto shrink-0">
                        <Tooltip content={showMembers ? s.hideMembers : s.showMembers}>
                            <IconButton
                                label={`${s.members}${members ? `: ${members.length}` : ''}`}
                                aria-pressed={showMembers}
                                onClick={toggleSidePanel}
                                className={cn(showMembers && 'text-fg')}
                            >
                                {s.members}
                                {members ? `: ${members.length}` : ''}
                            </IconButton>
                        </Tooltip>
                    </div>
                </header>
                {topicFor === channel.id && channel.topic && (
                    <p className="petal-content shrink-0 animate-fade-in border-b border-line px-[2ch] py-1.5 break-words whitespace-pre-wrap text-dim">
                        {channel.topic}
                    </p>
                )}
                <div key={channel.id} className="flex min-h-0 flex-1 animate-view-in flex-col">
                    {channel.type === 'text' ? (
                        <ChatView
                            target={target}
                            readId={readId}
                            openThread={(m) => setThread(m.id)}
                        />
                    ) : (
                        <VoiceStage target={target} />
                    )}
                </div>
            </div>
            {inspecting && !phone && v.status !== 'idle' ? (
                <Inspector />
            ) : thread && channel.type === 'text' ? (
                <ThreadPanel target={target} rootId={thread} onClose={() => setThread()} />
            ) : (
                <SlidePanel open={showMembers}>
                    <MemberList />
                </SlidePanel>
            )}
        </div>
    );
}
