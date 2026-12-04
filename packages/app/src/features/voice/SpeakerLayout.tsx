import type { ReactNode } from 'react';
import { strings } from '@petal/strings';
import { cn } from '@petal/ui';
import { type TileProps } from './VideoTile';
import type { Tile } from './useTiles';

const s = strings.voice.stage;

type Render = (tile: Tile, extra?: Partial<TileProps>) => ReactNode;

// One featured tile with everyone else in a strip below it, or beside it on desktop.
export function SpeakerLayout({
    featured,
    others,
    side,
    phone,
    tile,
}: {
    featured: Tile | undefined;
    others: Tile[];
    side: boolean;
    phone: boolean;
    tile: Render;
}) {
    return (
        <div className={cn('flex min-h-0 flex-1 gap-[1ch]', side ? 'flex-row' : 'flex-col')}>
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
    );
}
