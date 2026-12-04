import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { strings } from '@petal/strings';
import { ActionMenu, cn, IconButton, Tooltip } from '@petal/ui';
import { membersQuery } from '#app/lib/queries';
import { can, channelBits } from '#app/lib/permissions';
import { sidePanel } from '#app/lib/panels';
import { isUnread, readsQuery } from '#app/lib/reads';
import { useServices } from '#app/lib/services';
import type { ChatTarget } from '#app/lib/target';
import { participants, voice } from '#app/voice/store';
import { prefs, updatePrefs } from '#app/lib/prefs';
import { useSettingsLayer } from '#app/lib/settings';
import { Content } from '#app/lib/rich';
import { Elapsed } from '#app/features/voice/Elapsed';
import { featuredTile, fullscreenTile, pinnedTile } from '#app/features/voice/stage';
import { inspectorOpen } from '#app/voice/ui';
import { ChatView } from '#app/features/chat/ChatView';
import { ThreadPanel } from '#app/features/chat/ThreadPanel';
import { Inspector } from '#app/features/voice/Inspector';
import { VoiceStage } from '#app/features/voice/VoiceStage';
import { SideSlot } from '#app/features/shell/SlidePanel';
import { PhoneBack } from '#app/features/shell/PhoneBack';
import { PHONE, useMediaQuery } from '#app/lib/media';
import {
    channelActions,
    useCopyChannelLink,
    useMarkRead,
    type ChannelEdit,
} from '#app/features/nav/serverActions';
import { EditChannelDialog } from './dialogs/EditChannelDialog';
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
    const markRead = useMarkRead(server.id);
    const p = prefs.use();
    const settingsLayer = useSettingsLayer();
    const here = (participants.use()[channelId] ?? []).length;
    const inThisCall = v.channelId === channelId && v.status === 'connected';
    const copyLink = useCopyChannelLink();
    const [editing, setEditing] = useState<ChannelEdit | null>(null);
    // Kept after the thread closes, so the panel can slide shut with it still inside.
    const lastThread = useRef(thread);
    if (thread) lastThread.current = thread;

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
    const docked = inspecting && !phone && v.status !== 'idle';
    const membersShown = showMembers && !docked && !(thread && channel.type === 'text');
    // The side area holds one panel; asking for members replaces whatever is there.
    const openMembers = () => {
        if (thread) setThread();
        if (docked) inspectorOpen.set(false);
        sidePanel.set(true);
    };
    const toggleMembers = () => (membersShown ? sidePanel.set(false) : openMembers());
    const menu = (
        <ActionMenu
            title={
                <span className="block">
                    <span className="petal-content text-fg">
                        <span className="text-accent">{glyph}</span> {channel.name}
                    </span>
                    {channel.topic && (
                        <span className="petal-content block text-[0.9em] font-normal whitespace-normal text-dim">
                            {channel.topic}
                        </span>
                    )}
                </span>
            }
            groups={[
                ...(inThisCall
                    ? [
                          (['grid', 'speaker'] as const).map((layout) => ({
                              key: layout,
                              icon: layout === 'grid' ? '▦' : '▣',
                              label: strings.voice.stage.layouts[layout],
                              hint: p.callLayout === layout ? '✓' : undefined,
                              onSelect: () => {
                                  if (layout === 'grid') pinnedTile.set(null);
                                  updatePrefs({ callLayout: layout });
                              },
                          })),
                          [
                              {
                                  key: 'full',
                                  icon: '⤢',
                                  label: strings.voice.stage.fullscreenAction,
                                  onSelect: () => fullscreenTile.set(featuredTile.get()),
                              },
                              {
                                  key: 'voice',
                                  icon: '⚙',
                                  label: strings.voice.stage.voiceSettings,
                                  onSelect: () => settingsLayer.open('voice'),
                              },
                          ],
                      ]
                    : []),
                ...channelActions({
                    unread: isUnread(reads?.find((r) => r.channelId === channel.id)),
                    editable: can(target.permissions, 'manageChannels'),
                    markRead: () => markRead([channel.id]),
                    copyLink: () => void copyLink(channel),
                    edit: setEditing,
                    members: { count: members?.length, open: openMembers },
                }),
            ]}
            trigger={
                <IconButton
                    label={strings.nav.channel.actionsFor(channel.name)}
                    className="-mr-[1ch] h-[44px] w-[44px]"
                >
                    ⋯
                </IconButton>
            }
        />
    );
    return (
        <div className="flex min-h-0 flex-1">
            <div className="flex min-w-0 flex-1 flex-col">
                <header
                    className={cn(
                        'flex shrink-0 gap-[1ch] overflow-hidden border-b border-line px-[2ch] whitespace-nowrap',
                        phone ? 'min-h-[52px] items-center' : 'items-baseline py-1.5',
                    )}
                >
                    <PhoneBack
                        to={server.name}
                        onBack={() =>
                            void navigate({
                                to: '/servers/$serverId',
                                params: { serverId: server.id },
                            })
                        }
                    />
                    {phone ? (
                        <button
                            type="button"
                            aria-expanded={channel.topic ? topicFor === channel.id : undefined}
                            onClick={() =>
                                channel.topic &&
                                setTopicFor(topicFor === channel.id ? null : channel.id)
                            }
                            className="min-w-0 flex-1 self-center text-left leading-tight outline-none"
                        >
                            <h1 className="truncate font-bold">
                                <span className="text-accent">{glyph}</span>{' '}
                                <span className="petal-content">{channel.name}</span>
                            </h1>
                            {channel.type === 'voice' ? (
                                <span className="block truncate text-[0.85em] text-dim">
                                    {inThisCall && v.since ? (
                                        <Elapsed since={v.since} />
                                    ) : (
                                        <Content>{server.name}</Content>
                                    )}
                                    {here > 0 && <> · {strings.voice.bar.inCall(here)}</>}
                                </span>
                            ) : (
                                channel.topic && (
                                    <span className="petal-content block truncate text-[0.85em] text-dim">
                                        {channel.topic}
                                    </span>
                                )
                            )}
                        </button>
                    ) : (
                        <>
                            <span className="font-bold text-accent">{glyph}</span>
                            <h1 className="petal-content min-w-0 shrink-0 truncate font-bold">
                                {channel.name}
                            </h1>
                            {channel.topic && (
                                <button
                                    type="button"
                                    aria-expanded={topicFor === channel.id}
                                    aria-label={s.showTopic}
                                    onClick={() =>
                                        setTopicFor(topicFor === channel.id ? null : channel.id)
                                    }
                                    className="petal-content min-w-0 flex-1 basis-0 truncate text-left text-dim outline-none hover:text-fg focus-visible:text-accent"
                                >
                                    {channel.topic}
                                </button>
                            )}
                        </>
                    )}
                    <div className="ml-auto shrink-0 self-center">
                        {phone ? (
                            menu
                        ) : (
                            <Tooltip content={membersShown ? s.hideMembers : s.showMembers}>
                                <IconButton
                                    label={`${s.members}${members ? `: ${members.length}` : ''}`}
                                    aria-pressed={membersShown}
                                    onClick={toggleMembers}
                                    className={cn(membersShown && 'text-fg')}
                                >
                                    {s.members}
                                    {members ? `: ${members.length}` : ''}
                                </IconButton>
                            </Tooltip>
                        )}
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
            {editing && (
                <EditChannelDialog
                    open
                    onOpenChange={(open) => !open && setEditing(null)}
                    channel={channel}
                    initial={editing}
                />
            )}
            {docked ? (
                <Inspector />
            ) : (
                <SideSlot
                    active={
                        thread && channel.type === 'text'
                            ? 'thread'
                            : membersShown
                              ? 'members'
                              : null
                    }
                    render={(panel) =>
                        panel === 'members' ? (
                            <MemberList />
                        ) : (
                            lastThread.current && (
                                <ThreadPanel
                                    target={target}
                                    rootId={lastThread.current}
                                    onClose={() => setThread()}
                                />
                            )
                        )
                    }
                />
            )}
        </div>
    );
}
