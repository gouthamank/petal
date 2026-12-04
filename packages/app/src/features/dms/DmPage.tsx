import { useRef } from 'react';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { dmTitle, type Dm } from '@petal/protocol';
import { list, strings } from '@petal/strings';
import { Avatar, Button, cn, IconButton, nameColor, Tooltip } from '@petal/ui';
import { dmMembers, dmsQuery } from '#app/lib/dms';
import { DM_PERMISSIONS } from '#app/lib/permissions';
import { sidePanel, toggleSidePanel } from '#app/lib/panels';
import { useRealtime } from '#app/lib/realtime';
import { Content } from '#app/lib/rich';
import { useServices } from '#app/lib/services';
import type { ChatTarget } from '#app/lib/target';
import { joinVoice } from '#app/voice/controller';
import { participants, voice } from '#app/voice/store';
import { inspectorOpen } from '#app/voice/ui';
import { ChatView } from '#app/features/chat/ChatView';
import { ThreadPanel } from '#app/features/chat/ThreadPanel';
import { useMe } from '#app/features/shell/useMe';
import { Inspector } from '#app/features/voice/Inspector';
import { VoiceStage } from '#app/features/voice/VoiceStage';
import { ResizablePanel } from '#app/features/shell/ResizablePanel';
import { SideSlot } from '#app/features/shell/SlidePanel';
import { PhoneBack } from '#app/features/shell/PhoneBack';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { PresenceGlyph } from './PresenceGlyph';
import { PeopleProvider, UserName } from '#app/features/profile/UserName';
import { usePresence } from '#app/lib/presence';

const s = strings.dms.page;

function CustomStatus({ userId }: { userId: string }) {
    const { status, text } = usePresence(userId);
    if (status === 'offline' || !text) return null;
    return <span className="petal-content min-w-0 truncate text-dim">{text}</span>;
}

function People({ dm }: { dm: Dm }) {
    const { api } = useServices();
    const me = useMe();
    return (
        <ResizablePanel
            id="members"
            side="right"
            label={s.people}
            defaultWidth="28ch"
            min={180}
            max={420}
            onClose={toggleSidePanel}
            className="petal-sidebar border-l border-line"
            bodyClassName="petal-sidebar-body overflow-y-auto py-2"
        >
            <h2 className="petal-section-head px-[1ch] text-dim">
                <span className="tui-only">── </span>
                {s.peopleHeading(dm.participants.length)}
            </h2>
            {dm.participants.map((p) => (
                <div
                    key={p.userId}
                    className="flex animate-slide-in items-center gap-[1ch] px-[1ch]"
                >
                    <Avatar name={p.name} src={api.assetUrl(p.image)} size={16} />
                    <span className="min-w-0 flex-1 truncate">
                        <UserName
                            userId={p.userId}
                            className={nameColor(p.userId, p.userId === me.id)}
                            title={`@${p.username}`}
                        >
                            {p.name}
                        </UserName>
                    </span>
                    <PresenceGlyph userId={p.userId} />
                </div>
            ))}
        </ResizablePanel>
    );
}

export function DmPage() {
    const { api } = useServices();
    const { socket } = useRealtime();
    const me = useMe();
    const { channelId } = useParams({ from: '/app/dm/$channelId' });
    const { thread } = useSearch({ from: '/app/dm/$channelId' });
    const navigate = useNavigate({ from: '/dm/$channelId' });
    const setThread = (id?: string) =>
        void navigate({ search: id ? { thread: id } : {}, replace: true });
    const dm = useSuspenseQuery(dmsQuery(api)).data.find((d) => d.id === channelId);
    const v = voice.use();
    const here = participants.use()[channelId] ?? [];
    const inspecting = inspectorOpen.use();
    const phone = useMediaQuery(PHONE);
    const showPeople = sidePanel.use();
    // Kept after the thread closes, so the panel can slide shut with it still inside.
    const lastThread = useRef(thread);
    if (thread) lastThread.current = thread;

    if (!dm) return <div className="m-auto text-dim">{s.closed}</div>;

    const title = dmTitle(dm, me.id);
    const other = dm.kind === 'dm' ? dm.participants.find((p) => p.userId !== me.id) : undefined;
    const target: ChatTarget = {
        channelId: dm.id,
        serverId: null,
        name: title,
        glyph: dm.kind === 'dm' ? '@' : '&',
        permissions: DM_PERMISSIONS,
        members: dmMembers(dm),
    };
    const inCall = v.channelId === dm.id && v.status !== 'idle' && v.status !== 'error';
    const docked = inspecting && !phone && inCall;
    const peopleShown = showPeople && !docked && !thread;
    // The side area holds one panel; asking for people replaces whatever is there.
    const togglePeople = () => {
        if (peopleShown) return sidePanel.set(false);
        if (thread) setThread();
        if (docked) inspectorOpen.set(false);
        sidePanel.set(true);
    };
    const live = here.length > 0;

    return (
        <PeopleProvider people={dm.participants}>
            <main className="flex min-h-0 flex-1">
                <div className="flex min-w-0 flex-1 flex-col">
                    <header className="flex shrink-0 items-baseline gap-[1ch] overflow-hidden border-b border-line px-[2ch] py-1.5 whitespace-nowrap">
                        <PhoneBack
                            to={strings.home.phone.tabs.direct}
                            onBack={() => void navigate({ to: '/', search: { tab: 'direct' } })}
                        />
                        {other ? (
                            <PresenceGlyph userId={other.userId} />
                        ) : (
                            <span className="font-bold text-accent">&amp;</span>
                        )}
                        <h1 className="min-w-0 truncate font-bold">
                            {other ? (
                                <UserName userId={other.userId}>{title}</UserName>
                            ) : (
                                <span className="petal-content">{title}</span>
                            )}
                        </h1>
                        {other && (
                            <span className="petal-content truncate text-dim max-[640px]:hidden">
                                @{other.username}
                            </span>
                        )}
                        <span className="min-w-0 truncate max-[640px]:hidden">
                            {other ? (
                                <CustomStatus userId={other.userId} />
                            ) : (
                                <span className="text-dim">{s.count(dm.participants.length)}</span>
                            )}
                        </span>
                        <div className="ml-auto flex shrink-0 items-baseline gap-[2ch]">
                            {!inCall && (
                                <Button
                                    variant={live ? 'primary' : 'default'}
                                    disabled={!socket || v.status === 'joining'}
                                    onClick={() => socket && void joinVoice(socket, dm.id, null)}
                                >
                                    <span aria-hidden>☏</span> {live ? s.joinCall : s.call}
                                </Button>
                            )}
                            {dm.kind === 'group' && (
                                <Tooltip content={peopleShown ? s.hidePeople : s.showPeople}>
                                    <IconButton
                                        label={s.togglePeople}
                                        aria-pressed={peopleShown}
                                        onClick={togglePeople}
                                        className={cn(peopleShown && 'text-fg')}
                                    >
                                        {s.people}
                                    </IconButton>
                                </Tooltip>
                            )}
                        </div>
                    </header>
                    {inCall && (
                        <div className="flex max-h-[55%] min-h-[30%] shrink-0 animate-fade-in flex-col border-b border-line">
                            <VoiceStage target={target} />
                        </div>
                    )}
                    {!inCall && live && (
                        <div className="shrink-0 animate-fade-in border-b border-line px-[2ch] py-1 text-dim">
                            <span className="text-ok">☏</span> {s.callInProgress} ·{' '}
                            <Content>
                                {list(
                                    here.map(
                                        (p) =>
                                            dm.participants.find((x) => x.userId === p.userId)
                                                ?.name ?? s.someone,
                                    ),
                                )}
                            </Content>
                        </div>
                    )}
                    <div key={dm.id} className="flex min-h-0 flex-1 animate-view-in flex-col">
                        <ChatView
                            target={target}
                            readId={dm.lastReadId}
                            openThread={(m) => setThread(m.id)}
                        />
                    </div>
                </div>
                {docked ? (
                    <Inspector />
                ) : (
                    <SideSlot
                        active={
                            thread ? 'thread' : dm.kind === 'group' && peopleShown ? 'people' : null
                        }
                        render={(panel) =>
                            panel === 'people' ? (
                                <People dm={dm} />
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
            </main>
        </PeopleProvider>
    );
}
