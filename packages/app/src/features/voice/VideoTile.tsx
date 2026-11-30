import { useEffect, useRef } from 'react';
import { strings } from '@petal/strings';
import { Avatar, cn, nameColor } from '@petal/ui';
import { useServices } from '#app/lib/services';
import { preferWidth } from '#app/voice/controller';
import { useSpeaking } from './useSpeaking';

const s = strings.voice.tile;

export interface TileProps {
    userId: string;
    name: string;
    track?: MediaStreamTrack;
    consumerId?: string;
    mirror?: boolean;
    screen?: boolean;
    muted?: boolean;
    deafened?: boolean;
    image?: string | null;
    isMe?: boolean;
    large?: boolean;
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
    image,
    isMe,
    large,
}: TileProps) {
    const { api } = useServices();
    const video = useRef<HTMLVideoElement>(null);
    const box = useRef<HTMLDivElement>(null);
    useSpeaking(box, userId, { muted: muted || screen, self: isMe });

    useEffect(() => {
        const el = video.current;
        if (!el || !track) return;
        el.srcObject = new MediaStream([track]);
        void el.play().catch(() => {});
    }, [track]);

    useEffect(() => {
        const el = box.current;
        if (!el || !consumerId) return;
        const observer = new ResizeObserver(([entry]) => {
            if (entry) preferWidth(consumerId, entry.contentRect.width * window.devicePixelRatio);
        });
        observer.observe(el);
        return () => observer.disconnect();
    }, [consumerId]);

    return (
        <div
            ref={box}
            className={cn(
                'group relative flex animate-rise flex-col overflow-hidden rounded-box border border-line bg-bg-2 transition-colors duration-200',
                large ? 'min-h-[40vh]' : 'aspect-video',
                track && 'data-[speaking]:border-ok',
            )}
        >
            {track ? (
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
            <div className="absolute inset-x-0 bottom-0 flex items-center gap-[1ch] bg-bg/80 px-[1ch]">
                <span className={cn('truncate petal-content', nameColor(userId, isMe))}>
                    {name}
                </span>
                {isMe && !screen && <span className="text-dim">{s.you}</span>}
                {screen && <span className="text-dim">· {s.screen}</span>}
                <span className="ml-auto text-dim">
                    {deafened ? (
                        <span className="text-err">
                            <span aria-hidden>⊘</span> {s.deafened}
                        </span>
                    ) : muted ? (
                        <span className="text-err">
                            <span aria-hidden>⊘</span> {s.muted}
                        </span>
                    ) : (
                        ''
                    )}
                </span>
            </div>
        </div>
    );
}
