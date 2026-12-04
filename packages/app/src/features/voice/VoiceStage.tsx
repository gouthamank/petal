import type { Participant } from '@petal/protocol';
import { strings } from '@petal/strings';
import { useEffect, useRef, useState } from 'react';
import { Avatar, Box, Button, Choice, cn, Icon, Kbd, nameColor, Spinner } from '@petal/ui';
import { useServices } from '#app/lib/services';
import { useRealtime } from '#app/lib/realtime';
import { Content, rich } from '#app/lib/rich';
import type { ChatTarget } from '#app/lib/target';
import { joinVoice, leaveVoice, toggleDeafen, toggleMute } from '#app/voice/controller';
import { participants, voice } from '#app/voice/store';
import { useMe } from '#app/features/shell/useMe';
import { overlay } from '#app/lib/overlays';
import { prefs, updatePrefs } from '#app/lib/prefs';
import { isTyping } from '#app/features/shell/useShortcuts';
import {
    featuredTile,
    fullscreenTile,
    pinnedTile,
    tileId,
    togglePin,
    useLastSpeaker,
    type TileId,
} from './stage';
import { ModerationMenu } from './ModerationMenu';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { VideoTile, type TileProps } from './VideoTile';

const s = strings.voice.stage;

export function VoiceStage({ target }: { target: ChatTarget }) {
    const { socket } = useRealtime();
    const me = useMe();
    const v = voice.use();
    const here = participants.use()[target.channelId] ?? [];
    const { members } = target;
    const channel = { id: target.channelId, name: target.name };
    const name = (userId: string) => {
        const m = members.find((x) => x.userId === userId);
        return m?.name ?? s.someone;
    };
    const inCall = v.channelId === channel.id && v.status !== 'idle' && v.status !== 'error';
    const phone = useMediaQuery(PHONE);

    if (!inCall && phone) {
        return <PhonePrejoin target={target} here={here} name={name} />;
    }

    if (!inCall) {
        return (
            <div className="m-auto flex w-full max-w-[60ch] animate-rise flex-col gap-4 px-[2ch]">
                <Box
                    title={
                        <span className="text-accent">
                            ♪ <Content>{channel.name}</Content>
                        </span>
                    }
                >
                    {here.length ? (
                        <ul className="mb-3">
                            {here.map((p) => (
                                <li key={p.userId} className="flex gap-[1ch]">
                                    <span className="text-ok">●</span>
                                    <span
                                        className={cn(
                                            'petal-content',
                                            nameColor(p.userId, p.userId === me.id),
                                        )}
                                    >
                                        {name(p.userId)}
                                    </span>
                                    <span className="text-dim">
                                        {[
                                            p.muted && s.muted,
                                            p.deafened && s.deafened,
                                            p.camera && s.camera,
                                            p.screen && s.sharing,
                                        ]
                                            .filter(Boolean)
                                            .join(' · ')}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="mb-3 text-dim">{s.empty}</p>
                    )}
                    {here.some((p) => p.userId === me.id) && (
                        <p className="mb-3 text-dim">{s.elsewhere}</p>
                    )}
                    <Button
                        variant="primary"
                        disabled={!socket || v.status === 'joining'}
                        onClick={() =>
                            socket && void joinVoice(socket, target.channelId, target.serverId)
                        }
                    >
                        {v.status === 'joining'
                            ? s.joining
                            : here.some((p) => p.userId === me.id)
                              ? s.moveHere
                              : rich(s.join, {
                                    channel: (
                                        <>
                                            <span aria-hidden>♪ </span>
                                            <Content>{channel.name}</Content>
                                        </>
                                    ),
                                })}
                    </Button>
                    {v.status === 'error' && v.error && (
                        <p className="mt-2 text-err">
                            <Icon name="cross" /> {v.error}
                        </p>
                    )}
                </Box>
            </div>
        );
    }

    if (v.status === 'joining') {
        return (
            <div className="m-auto text-dim">
                <Spinner />{' '}
                {rich(s.connecting, {
                    channel: (
                        <>
                            ♪ <Content>{channel.name}</Content>
                        </>
                    ),
                })}
            </div>
        );
    }

    return <CallView target={target} name={name} />;
}

interface Tile {
    id: TileId;
    props: TileProps;
    participant?: Participant;
}

function useTiles(target: ChatTarget, name: (userId: string) => string): Tile[] {
    const me = useMe();
    const v = voice.use();
    const here = participants.use()[target.channelId] ?? [];
    const people = here.length
        ? here
        : [
              {
                  userId: me.id,
                  muted: v.muted,
                  deafened: v.deafened,
                  serverMuted: v.serverMuted,
                  serverDeafened: v.serverDeafened,
                  camera: false,
                  screen: false,
              },
          ];
    const screens = [
        ...(v.local.screen
            ? [{ userId: me.id, track: v.local.screen, consumerId: undefined }]
            : []),
        ...Object.entries(v.remotes).flatMap(([userId, m]) =>
            m.screen ? [{ userId, track: m.screen.track, consumerId: m.screen.consumerId }] : [],
        ),
    ];
    return [
        ...screens.map((x) => ({
            id: tileId('screen', x.userId),
            props: {
                userId: x.userId,
                name: name(x.userId),
                track: x.track,
                consumerId: x.consumerId,
                screen: true,
                isMe: x.userId === me.id,
            },
        })),
        ...people.map((p) => {
            const isMe = p.userId === me.id;
            const remote = v.remotes[p.userId];
            return {
                id: tileId('cam', p.userId),
                props: {
                    userId: p.userId,
                    name: name(p.userId),
                    track: isMe ? v.local.camera : remote?.camera?.track,
                    consumerId: isMe ? undefined : remote?.camera?.consumerId,
                    mirror: isMe,
                    muted: isMe ? v.muted : p.muted,
                    deafened: isMe ? v.deafened : p.deafened,
                    serverMuted: p.serverMuted,
                    serverDeafened: p.serverDeafened,
                    image: target.members.find((m) => m.userId === p.userId)?.image,
                    isMe,
                },
                participant: p,
            };
        }),
    ];
}

function CallView({ target, name }: { target: ChatTarget; name: (userId: string) => string }) {
    const me = useMe();
    const p = prefs.use();
    const phone = useMediaQuery(PHONE);
    const tiles = useTiles(target, name);
    const pinned = pinnedTile.use();
    const full = fullscreenTile.use();
    const cams = tiles.filter((t) => !t.props.screen).map((t) => t.props.userId);
    const speaker = useLastSpeaker(cams, me.id);
    const screens = tiles.filter((t) => t.props.screen);
    const featured =
        tiles.find((t) => t.id === pinned) ??
        screens.at(-1) ??
        tiles.find((t) => t.id === (speaker && tileId('cam', speaker))) ??
        tiles[0];

    useEffect(() => {
        featuredTile.set(featured?.id ?? null);
        return () => featuredTile.set(null);
    }, [featured?.id]);

    useEffect(() => {
        if (pinned && !tiles.some((t) => t.id === pinned)) pinnedTile.set(null);
        if (full && !tiles.some((t) => t.id === full)) fullscreenTile.set(null);
    }, [tiles, pinned, full]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (
                e.metaKey ||
                e.ctrlKey ||
                e.altKey ||
                overlay.get() ||
                isTyping(document.activeElement)
            )
                return;
            if (e.key.toLowerCase() === 'f' && featured && !fullscreenTile.get()) {
                e.preventDefault();
                fullscreenTile.set(featured.id);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [featured]);

    const tile = ({ id, props, participant }: Tile, extra: Partial<TileProps> = {}) => (
        <VideoTile
            key={id}
            {...props}
            {...extra}
            actions={
                target.serverId &&
                participant && (
                    <ModerationMenu
                        serverId={target.serverId}
                        channelId={target.channelId}
                        participant={participant}
                        name={props.name}
                    />
                )
            }
            pinned={pinned === id}
            onPin={
                phone
                    ? undefined
                    : () => {
                          if (pinned !== id && p.callLayout === 'grid')
                              updatePrefs({ callLayout: 'speaker' });
                          togglePin(id);
                      }
            }
            onFullscreen={phone ? undefined : () => fullscreenTile.set(id)}
            onTap={
                phone
                    ? () => {
                          // Tapping the pinned tile goes back to the grid; any other tile takes the stage.
                          if (pinned === id && p.callLayout === 'speaker') {
                              pinnedTile.set(null);
                              updatePrefs({ callLayout: 'grid' });
                          } else {
                              pinnedTile.set(id);
                              updatePrefs({ callLayout: 'speaker' });
                          }
                      }
                    : undefined
            }
        />
    );

    const others = tiles.filter((t) => t.id !== featured?.id);
    // A side strip leaves no room for the speaker on a phone, so phones always stack it below.
    const side = p.callStrip === 'side' && !phone;

    return (
        <div
            className={cn(
                'flex min-h-0 flex-1 flex-col',
                phone ? 'gap-2 p-2.5' : 'gap-[1ch] p-[2ch]',
            )}
        >
            {!phone && (
                <div className="flex flex-wrap items-center gap-x-[3ch] gap-y-1">
                    <Choice
                        label={s.view}
                        value={p.callLayout}
                        onChange={(callLayout) => updatePrefs({ callLayout })}
                        options={(['grid', 'speaker'] as const).map((value) => ({
                            value,
                            label: s.layouts[value],
                        }))}
                    />
                    {p.callLayout === 'speaker' && others.length > 0 && !phone && (
                        <Choice
                            label={s.strip}
                            value={p.callStrip}
                            onChange={(callStrip) => updatePrefs({ callStrip })}
                            options={(['bottom', 'side'] as const).map((value) => ({
                                value,
                                label: s.strips[value],
                            }))}
                        />
                    )}
                </div>
            )}
            {phone && p.callLayout === 'grid' ? (
                <div
                    className={cn(
                        'grid min-h-0 flex-1 gap-2 overflow-y-auto',
                        // One or two people share the height; more go into two columns that scroll.
                        tiles.length <= 2
                            ? 'auto-rows-fr'
                            : 'grid-cols-2 auto-rows-[minmax(160px,1fr)]',
                    )}
                >
                    {tiles.map((t) => tile(t, { fill: true }))}
                </div>
            ) : p.callLayout === 'grid' ? (
                <div className="flex min-h-0 flex-1 flex-col gap-[1ch] overflow-y-auto">
                    {screens.map((t) => tile(t, { large: true }))}
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,32ch),1fr))] gap-[1ch]">
                        {tiles.filter((t) => !t.props.screen).map((t) => tile(t))}
                    </div>
                </div>
            ) : (
                <div
                    className={cn('flex min-h-0 flex-1 gap-[1ch]', side ? 'flex-row' : 'flex-col')}
                >
                    <div className="flex min-h-0 min-w-0 flex-1">
                        {featured && tile(featured, { fill: true })}
                    </div>
                    {others.length > 0 && (
                        <div
                            aria-label={s.participants}
                            className={cn(
                                'flex shrink-0 gap-[1ch]',
                                side
                                    ? 'w-[30ch] flex-col overflow-y-auto'
                                    : phone
                                      ? 'h-[96px] flex-row gap-2 overflow-x-auto [&>*]:w-[96px] [&>*]:shrink-0'
                                      : 'flex-row overflow-x-auto [&>*]:w-[28ch] [&>*]:shrink-0',
                            )}
                        >
                            {others.map((t) => tile(t, phone ? { fill: true } : {}))}
                        </div>
                    )}
                </div>
            )}
            {full && <FullscreenView tiles={tiles} />}
        </div>
    );
}

function FullscreenView({ tiles }: { tiles: Tile[] }) {
    const ref = useRef<HTMLDivElement>(null);
    const v = voice.use();
    const id = fullscreenTile.use();
    const [strip, setStrip] = useState(true);
    const [controls, setControls] = useState(true);
    const hide = useRef<ReturnType<typeof setTimeout>>(undefined);
    const featured = tiles.find((t) => t.id === id);
    const others = tiles.filter((t) => t.id !== id);

    const wake = () => {
        setControls(true);
        clearTimeout(hide.current);
        hide.current = setTimeout(() => setControls(false), 2500);
    };

    useEffect(() => {
        const el = ref.current;
        // Without the Fullscreen API (or if refused) this still works as an in-app overlay.
        void el?.requestFullscreen?.().catch(() => {});
        const onChange = () => !document.fullscreenElement && fullscreenTile.set(null);
        const onKey = (e: KeyboardEvent) => {
            if (e.metaKey || e.ctrlKey || e.altKey) return;
            if (e.key === 'Escape') fullscreenTile.set(null);
            if (e.key.toLowerCase() === 's') setStrip((x) => !x);
            if (e.key.toLowerCase() === 'f') fullscreenTile.set(null);
        };
        document.addEventListener('fullscreenchange', onChange);
        window.addEventListener('keydown', onKey);
        wake();
        return () => {
            document.removeEventListener('fullscreenchange', onChange);
            window.removeEventListener('keydown', onKey);
            clearTimeout(hide.current);
            if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
        };
    }, []);

    const bar = strings.voice.bar;
    const keys = strings.common.keys;
    return (
        <div
            ref={ref}
            role="dialog"
            aria-label={s.fullscreenLabel}
            onMouseMove={wake}
            className={cn(
                'fixed inset-0 z-50 flex flex-col bg-bg pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]',
                !controls && 'cursor-none',
            )}
        >
            <div className="flex min-h-0 flex-1 p-[1ch]">
                {featured && <VideoTile key={featured.id} {...featured.props} fill />}
            </div>
            {strip && others.length > 0 && (
                <div
                    aria-label={s.participants}
                    className="flex shrink-0 gap-[1ch] overflow-x-auto px-[1ch] pb-[1ch] [&>*]:w-[24ch] [&>*]:shrink-0"
                >
                    {others.map((t) => (
                        <button
                            key={t.id}
                            type="button"
                            aria-label={t.props.name}
                            onClick={() => fullscreenTile.set(t.id)}
                            className="text-left outline-none focus-visible:ring-2 focus-visible:ring-accent"
                        >
                            <VideoTile {...t.props} />
                        </button>
                    ))}
                </div>
            )}
            <div
                className={cn(
                    'absolute top-[1ch] left-1/2 flex max-w-[calc(100%-2ch)] -translate-x-1/2 flex-wrap items-center justify-center gap-x-[2ch] gap-y-1 rounded-box border border-line bg-bg/90 px-[2ch] py-1 transition-opacity duration-300',
                    controls ? 'opacity-100' : 'pointer-events-none opacity-0',
                )}
            >
                <Button
                    disabled={v.serverMuted || v.serverDeafened}
                    onClick={() => void toggleMute()}
                >
                    {v.muted ? bar.unmute : bar.mute}
                </Button>
                <Button disabled={v.serverDeafened} onClick={() => void toggleDeafen()}>
                    {v.deafened ? bar.undeafen : bar.deafen}
                </Button>
                {others.length > 0 && (
                    <Button aria-pressed={strip} onClick={() => setStrip((x) => !x)}>
                        {strip ? s.hideStrip : s.showStrip}
                    </Button>
                )}
                <Button onClick={() => fullscreenTile.set(null)}>{s.exitFullscreen}</Button>
                <Button
                    variant="danger"
                    onClick={() => {
                        fullscreenTile.set(null);
                        void leaveVoice();
                    }}
                >
                    {bar.leave}
                </Button>
                <span className="whitespace-nowrap text-dim">
                    {rich(s.keys, {
                        strip: <Kbd>{keys.strip}</Kbd>,
                        exit: <Kbd>{keys.esc}</Kbd>,
                    })}
                </span>
            </div>
        </div>
    );
}

function PhonePrejoin({
    target,
    here,
    name,
}: {
    target: ChatTarget;
    here: Participant[];
    name(userId: string): string;
}) {
    const { api } = useServices();
    const { socket } = useRealtime();
    const me = useMe();
    const v = voice.use();
    const image = (userId: string) =>
        target.members.find((m) => m.userId === userId)?.image ?? null;
    const elsewhere = here.some((p) => p.userId === me.id);
    return (
        <div className="flex min-h-0 flex-1 animate-rise flex-col gap-3 p-[2ch]">
            <section className="rounded-box border border-line p-[1.5ch]">
                <h2 className="mb-2 text-[0.9em] text-dim">{here.length ? s.here : s.empty}</h2>
                {here.length > 0 && (
                    <ul className="flex flex-wrap gap-[2ch]">
                        {here.map((p) => (
                            <li key={p.userId} className="flex w-[8ch] flex-col items-center gap-1">
                                <Avatar
                                    name={name(p.userId)}
                                    src={api.assetUrl(image(p.userId))}
                                    size={44}
                                    className={cn(
                                        !image(p.userId) && nameColor(p.userId, p.userId === me.id),
                                    )}
                                />
                                <span className="petal-content w-full truncate text-center text-[0.9em]">
                                    {name(p.userId)}
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
            <div className="flex-1" />
            {elsewhere && <p className="text-center text-dim">{s.elsewhere}</p>}
            {v.status === 'error' && v.error && (
                <p className="text-err">
                    <Icon name="cross" /> {v.error}
                </p>
            )}
            <button
                type="button"
                disabled={!socket || v.status === 'joining'}
                onClick={() => socket && void joinVoice(socket, target.channelId, target.serverId)}
                className="min-h-[52px] rounded-box bg-accent font-bold text-accent-ink outline-none hover:brightness-110 focus-visible:ring-2 focus-visible:ring-fg disabled:opacity-60"
            >
                {v.status === 'joining'
                    ? s.joining
                    : elsewhere
                      ? s.moveHere
                      : rich(s.join, {
                            channel: (
                                <>
                                    <span aria-hidden>♪ </span>
                                    <Content>{target.name}</Content>
                                </>
                            ),
                        })}
            </button>
        </div>
    );
}
