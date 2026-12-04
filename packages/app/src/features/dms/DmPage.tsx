import { useRef } from 'react';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { dmTitle, type Dm } from '@petal/protocol';
import { list, strings } from '@petal/strings';
import {
    Avatar,
    Button,
    CloseKey,
    cn,
    Icon,
    IconButton,
    nameColor,
    PaneHeader,
    Tooltip,
} from '@petal/ui';
import { useEscape } from '#app/features/shell/useEscape';
import { dmsQuery } from '#app/lib/dms';
import { closeSidePanel, sidePanel, toggleSidePanel } from '#app/lib/panels';
import { useRealtime } from '#app/lib/realtime';
import { Content } from '#app/lib/rich';
import { useServices } from '#app/lib/services';
import { joinVoice } from '#app/voice/controller';
import { participants, voice } from '#app/voice/store';
import { inspectorOpen } from '#app/voice/ui';
import { ChatView } from '#app/features/chat/ChatView';
import { ThreadPanel } from '#app/features/chat/ThreadPanel';
import { useMe } from '#app/features/shell/useMe';
import { Inspector } from '#app/features/voice/Inspector';
import { ResizablePanel } from '#app/features/shell/ResizablePanel';
import { SideSlot } from '#app/features/shell/SlidePanel';
import { RootBack } from '#app/features/shell/PhoneBack';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { PresenceGlyph } from './PresenceGlyph';
import { dmTarget } from './dmTarget';
import { PeopleProvider, UserName } from '#app/features/profile/UserName';
import { usePresence } from '#app/lib/presence';

const s = strings.dms.page;

function CustomStatus({ userId, fallback }: { userId: string; fallback?: string }) {
    const { status, text } = usePresence(userId);
    if (status === 'offline' || !text) {
        return fallback ? <span className="petal-content">{fallback}</span> : null;
    }
    return <span className="petal-content min-w-0 truncate text-dim">{text}</span>;
}

function People({ dm }: { dm: Dm }) {
    const { api } = useServices();
    const phone = useMediaQuery(PHONE);
    const me = useMe();
    useEscape(closeSidePanel);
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
            headerClassName="!px-[1ch]"
            header={
                <>
                    <span className="min-w-0 flex-1 truncate font-bold">
                        {s.people}{' '}
                        <span className="font-normal text-dim">{dm.participants.length}</span>
                    </span>
                    <IconButton
                        label={strings.shell.panel.close(s.people)}
                        onClick={closeSidePanel}
                        className="-mr-[0.5ch]"
                    >
                        <CloseKey>{strings.common.keys.esc}</CloseKey>
                    </IconButton>
                </>
            }
            bodyClassName="petal-sidebar-body overflow-y-auto py-2"
        >
            {phone && (
                <h2 className="petal-section-head px-[1ch] text-dim">
                    <span className="tui-only">── </span>
                    {s.peopleHeading(dm.participants.length)}
                </h2>
            )}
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
    const target = dmTarget(dm, me.id);
    const inCall = v.channelId === dm.id && v.status !== 'idle' && v.status !== 'error';
    const openCall = () => {
        if (!inCall && socket) void joinVoice(socket, dm.id, null);
        void navigate({ to: '/dm/$channelId/call', params: { channelId: dm.id } });
    };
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
                    <PaneHeader as="header">
                        <RootBack />
                        {phone ? (
                            <>
                                <span className="relative shrink-0">
                                    <Avatar
                                        name={title}
                                        src={api.assetUrl(other?.image ?? null)}
                                        size={32}
                                    />
                                    {other && (
                                        <PresenceGlyph
                                            userId={other.userId}
                                            className="absolute -right-1 -bottom-1 rounded-full bg-bg text-[0.75em] leading-none"
                                        />
                                    )}
                                </span>
                                <div className="min-w-0 flex-1 leading-tight">
                                    <h1 className="truncate font-bold">
                                        {other ? (
                                            <UserName userId={other.userId}>{title}</UserName>
                                        ) : (
                                            <span className="petal-content">{title}</span>
                                        )}
                                    </h1>
                                    <span className="block truncate text-[0.85em] text-dim">
                                        {other ? (
                                            <CustomStatus
                                                userId={other.userId}
                                                fallback={`@${other.username}`}
                                            />
                                        ) : (
                                            s.count(dm.participants.length)
                                        )}
                                    </span>
                                </div>
                                <IconButton
                                    label={inCall ? s.openCall : live ? s.joinCall : s.call}
                                    onClick={openCall}
                                    disabled={!socket || v.status === 'joining'}
                                    className={cn(
                                        'h-[44px] w-[44px] shrink-0',
                                        (inCall || live) && '!text-ok',
                                    )}
                                >
                                    <Icon name="call" large />
                                </IconButton>
                                {dm.kind === 'group' && (
                                    <IconButton
                                        label={s.togglePeople}
                                        onClick={togglePeople}
                                        className="-mr-[1ch] h-[44px] w-[44px] shrink-0"
                                    >
                                        &amp;
                                    </IconButton>
                                )}
                            </>
                        ) : (
                            <>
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
                                    <span className="petal-content truncate text-dim">
                                        @{other.username}
                                    </span>
                                )}
                                <span className="min-w-0 truncate">
                                    {other ? (
                                        <CustomStatus userId={other.userId} />
                                    ) : (
                                        <span className="text-dim">
                                            {s.count(dm.participants.length)}
                                        </span>
                                    )}
                                </span>
                                <div className="ml-auto flex shrink-0 items-center gap-[2ch]">
                                    <Button
                                        variant={inCall || live ? 'primary' : 'default'}
                                        disabled={!socket || v.status === 'joining'}
                                        onClick={openCall}
                                    >
                                        <Icon name="call" />{' '}
                                        {inCall ? s.openCall : live ? s.joinCall : s.call}
                                    </Button>
                                    {dm.kind === 'group' && !peopleShown && (
                                        <Tooltip content={s.showPeople}>
                                            <IconButton
                                                label={s.togglePeople}
                                                onClick={togglePeople}
                                            >
                                                {s.people}
                                            </IconButton>
                                        </Tooltip>
                                    )}
                                </div>
                            </>
                        )}
                    </PaneHeader>
                    {!inCall && live && (
                        <div className="flex shrink-0 animate-fade-in items-center gap-[1ch] border-b border-line bg-ok/10 px-[2ch] py-1.5 text-dim">
                            <span className="min-w-0 flex-1 truncate">
                                <span className="text-ok">
                                    <Icon name="call" /> {s.callInProgress}
                                </span>{' '}
                                ·{' '}
                                <Content>
                                    {list(
                                        here.map(
                                            (p) =>
                                                dm.participants.find((x) => x.userId === p.userId)
                                                    ?.name ?? s.someone,
                                        ),
                                    )}
                                </Content>
                            </span>
                            <Button
                                variant="primary"
                                disabled={!socket || v.status === 'joining'}
                                onClick={openCall}
                                className={cn(phone && 'min-h-[36px]')}
                            >
                                {s.joinCall}
                            </Button>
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
