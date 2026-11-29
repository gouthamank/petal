import { useEffect, useRef } from 'react';
import { cn, nameColor } from '@petal/ui';
import { preferWidth } from '../../voice/controller';
import { levelBars } from '../../voice/ui';

export interface TileProps {
    userId: string;
    name: string;
    track?: MediaStreamTrack;
    consumerId?: string;
    mirror?: boolean;
    screen?: boolean;
    muted?: boolean;
    deafened?: boolean;
    volume?: number;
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
    volume,
    isMe,
    large,
}: TileProps) {
    const video = useRef<HTMLVideoElement>(null);
    const box = useRef<HTMLDivElement>(null);
    const speaking = volume !== undefined && !muted;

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
                'relative flex animate-rise flex-col overflow-hidden rounded-box border bg-bg-2 transition-colors',
                large ? 'min-h-[40vh]' : 'aspect-video',
                speaking ? 'border-ok' : 'border-line',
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
                <div className="flex flex-1 flex-col items-center justify-center gap-1">
                    <span className={cn('text-2xl font-bold', nameColor(userId, isMe))}>
                        {[...name][0]?.toUpperCase()}
                    </span>
                    <span className="text-ok">
                        {speaking ? (
                            levelBars(volume, 5)
                        ) : (
                            <span className="text-dim">{levelBars(undefined, 5)}</span>
                        )}
                    </span>
                </div>
            )}
            <div className="absolute inset-x-0 bottom-0 flex items-center gap-[1ch] bg-bg/80 px-[1ch]">
                <span className={cn('truncate', nameColor(userId, isMe))}>{name}</span>
                {screen && <span className="text-dim">· screen</span>}
                <span className="ml-auto text-dim">
                    {deafened ? (
                        <span className="text-err">⊘ deaf</span>
                    ) : muted ? (
                        <span className="text-err">⊘ muted</span>
                    ) : (
                        ''
                    )}
                </span>
            </div>
        </div>
    );
}
