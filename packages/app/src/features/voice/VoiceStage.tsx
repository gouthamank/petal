import { strings } from '@petal/strings';
import { useEffect, useRef, useState } from 'react';
import { Box, Button, Choice, cn, Icon, Kbd, nameColor, Spinner } from '@petal/ui';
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
} from './stage';
import { ModerationMenu } from './ModerationMenu';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { VideoTile, type TileProps } from './VideoTile';

import { GridLayout } from './GridLayout';
import { PhonePrejoin } from './PhonePrejoin';
import { SpeakerLayout } from './SpeakerLayout';
import { keymap, matches } from '#app/lib/keymap';
import { useRovingList } from '#app/lib/roving';
import { useTiles, type Tile } from './useTiles';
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

    const tileList = useRovingList<HTMLDivElement>({ toolbar: true });

    // Leaving fullscreen goes back to the tile it was entered from, if focus has nowhere better to be.
    const wasFull = useRef<string | null>(null);
    useEffect(() => {
        const prev = wasFull.current;
        wasFull.current = full;
        if (full || !prev) return;
        const active = document.activeElement;
        if (active && active !== document.body && !active.closest('[data-region="stage"]')) return;
        [...document.querySelectorAll<HTMLElement>('[data-tile]')]
            .find((el) => el.dataset.tile === prev)
            ?.focus();
    }, [full]);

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
            if (matches(e, keymap.stageFull.keys[0]!) && featured && !fullscreenTile.get()) {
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
            tileId={phone ? undefined : id}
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
            data-region="stage"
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
            <div
                ref={tileList.ref}
                onFocus={tileList.onFocus}
                onKeyDown={tileList.onKeyDown}
                className="contents"
            >
                {p.callLayout === 'grid' ? (
                    <GridLayout tiles={tiles} screens={screens} phone={phone} tile={tile} />
                ) : (
                    <SpeakerLayout
                        featured={featured}
                        others={others}
                        side={side}
                        phone={phone}
                        tile={tile}
                    />
                )}
            </div>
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
