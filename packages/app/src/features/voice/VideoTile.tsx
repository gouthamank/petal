import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { fill, strings as allStrings } from '@petal/strings';
import { Avatar, Button, cn, Icon, IconButton, nameColor } from '@petal/ui';
import { useServices } from '#app/lib/services';
import { preferWidth, toggleScreen } from '#app/voice/controller';
import { keymap, matches } from '#app/lib/keymap';
import { previewOwnShare } from './stage';
import { useSpeaking } from './useSpeaking';

const s = allStrings.voice.tile;
const st = allStrings.voice.stage;
const sm = allStrings.voice.moderation;

export interface TileProps {
    userId: string;
    name: string;
    track?: MediaStreamTrack;
    consumerId?: string;
    mirror?: boolean;
    screen?: boolean;
    muted?: boolean;
    deafened?: boolean;
    serverMuted?: boolean;
    serverDeafened?: boolean;
    image?: string | null;
    isMe?: boolean;
    large?: boolean;
    fill?: boolean;
    pinned?: boolean;
    onPin?(): void;
    onFullscreen?(): void;
    // Phones: tapping the tile pins it, in place of the hover pin button.
    onTap?(): void;
    actions?: ReactNode;
    // Desktop stage tiles: a stop in the stage's arrow-key list, found again by id after fullscreen.
    tileId?: string;
}

export function VideoTile({
    userId,
    name,
    track,
    consumerId,
    mirror,
    screen,
    muted,
    deafened,
    serverMuted,
    serverDeafened,
    image,
    isMe,
    large,
    fill: filled,
    pinned,
    onPin,
    onFullscreen,
    onTap,
    actions,
    tileId,
}: TileProps) {
    const { api } = useServices();
    const video = useRef<HTMLVideoElement>(null);
    const box = useRef<HTMLDivElement>(null);
    useSpeaking(box, userId, { muted: muted || screen, self: isMe });
    const ownShare = !!(isMe && screen);
    const preview = previewOwnShare.use();
    const showVideo = !!track && (!ownShare || preview);

    useEffect(() => {
        const el = video.current;
        if (!el || !track || !showVideo) return;
        el.srcObject = new MediaStream([track]);
        void el.play().catch(() => {});
    }, [track, showVideo]);

    useEffect(() => {
        const el = box.current;
        if (!el || !consumerId) return;
        const observer = new ResizeObserver(([entry]) => {
            if (entry) preferWidth(consumerId, entry.contentRect.width * window.devicePixelRatio);
        });
        observer.observe(el);
        return () => observer.disconnect();
    }, [consumerId]);

    const focusable = !!tileId && !!onFullscreen;
    const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
        if (e.target !== e.currentTarget || e.metaKey || e.ctrlKey || e.altKey) return;
        const act = (fn?: () => void) => {
            e.preventDefault();
            e.stopPropagation();
            fn?.();
        };
        if (matches(e, keymap.tileFull.keys[0]!)) return act(onFullscreen);
        if (onPin && matches(e, keymap.tilePin.keys[0]!)) return act(onPin);
    };

    return (
        <div
            ref={box}
            data-row={focusable ? '' : undefined}
            data-tile={tileId}
            tabIndex={focusable ? -1 : undefined}
            aria-label={focusable ? name : undefined}
            onKeyDown={focusable ? onKeyDown : undefined}
            onClick={(e) => {
                if (!(e.target as HTMLElement).closest('button')) onTap?.();
            }}
            className={cn(
                'group relative flex animate-rise flex-col overflow-hidden rounded-box border border-line bg-bg-2 transition-colors duration-200',
                onTap && 'cursor-pointer select-none',
                focusable &&
                    'outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent',
                filled ? 'h-full min-h-0 w-full' : large ? 'min-h-[40vh]' : 'aspect-video',
                track && 'data-[speaking]:border-ok',
            )}
        >
            {showVideo ? (
                <video
                    ref={video}
                    autoPlay
                    playsInline
                    muted
                    className={cn(
                        'h-full w-full bg-bg-3',
                        screen ? 'object-contain' : 'object-cover',
                        mirror && '-scale-x-100',
                    )}
                />
            ) : ownShare ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-2 p-[2ch] text-center">
                    <b>{s.ownShare}</b>
                    <p className="text-dim">{s.ownShareHint}</p>
                    <div className="flex flex-wrap justify-center gap-[2ch]">
                        <Button variant="danger" onClick={() => void toggleScreen()}>
                            {s.stopSharing}
                        </Button>
                        <Button onClick={() => previewOwnShare.set(true)}>{s.showPreview}</Button>
                    </div>
                </div>
            ) : (
                <div className="flex flex-1 items-center justify-center">
                    <Avatar
                        name={name}
                        src={api.assetUrl(image ?? null)}
                        size={64}
                        className={cn(
                            'text-2xl font-bold ring-ok ring-offset-4 ring-offset-bg-2 transition-shadow duration-200 group-data-[speaking]:ring-2',
                            !image && nameColor(userId, isMe),
                        )}
                    />
                </div>
            )}
            {ownShare && preview && (
                <div className="absolute top-1 left-1 rounded-[3px] bg-bg/80">
                    <Button variant="ghost" onClick={() => previewOwnShare.set(false)}>
                        {s.hidePreview}
                    </Button>
                </div>
            )}
            {(onPin || onFullscreen || actions) && (
                <div className="absolute top-1 right-1 flex gap-0.5 rounded-[3px] bg-bg/80 petal-reveal opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 has-[[aria-pressed=true]]:opacity-100 has-[[data-state=open]]:opacity-100">
                    {onPin && (
                        <IconButton
                            label={fill(pinned ? st.unpin : st.pin, { name })}
                            tabIndex={focusable ? -1 : undefined}
                            aria-pressed={!!pinned}
                            onClick={onPin}
                        >
                            {pinned ? '◆' : '◇'}
                        </IconButton>
                    )}
                    {onFullscreen && (
                        <IconButton
                            label={fill(st.fullscreen, { name })}
                            tabIndex={focusable ? -1 : undefined}
                            onClick={onFullscreen}
                        >
                            ⤢
                        </IconButton>
                    )}
                    {actions}
                </div>
            )}
            <div className="absolute inset-x-0 bottom-0 flex items-center gap-[1ch] bg-bg/80 px-[1ch]">
                <span className={cn('truncate petal-content', nameColor(userId, isMe))}>
                    {name}
                </span>
                {isMe && !screen && <span className="text-dim">{s.you}</span>}
                {screen && <span className="text-dim">· {s.screen}</span>}
                <span className="ml-auto text-dim">
                    {serverDeafened ? (
                        <span className="text-warn">
                            <Icon boxed name="headphones" off /> {sm.serverDeafened}
                        </span>
                    ) : serverMuted ? (
                        <span className="text-warn">
                            <Icon boxed name="mic" off /> {sm.serverMuted}
                        </span>
                    ) : deafened ? (
                        <span className="text-err">
                            <Icon name="headphones" off /> {s.deafened}
                        </span>
                    ) : muted ? (
                        <span className="text-err">
                            <Icon name="mic" off /> {s.muted}
                        </span>
                    ) : (
                        ''
                    )}
                </span>
            </div>
        </div>
    );
}
