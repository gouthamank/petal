import type { ReactNode } from 'react';
import { cn } from '@petal/ui';
import { type TileProps } from './VideoTile';
import type { Tile } from './useTiles';

type Render = (tile: Tile, extra?: Partial<TileProps>) => ReactNode;

// Everyone at the same size: screen shares full width above the cameras on desktop; phones fill the height.
export function GridLayout({
    tiles,
    screens,
    phone,
    tile,
}: {
    tiles: Tile[];
    screens: Tile[];
    phone: boolean;
    tile: Render;
}) {
    if (phone)
        return (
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
        );
    return (
        <div className="flex min-h-0 flex-1 flex-col gap-[1ch] overflow-y-auto">
            {screens.map((t) => tile(t, { large: true }))}
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,32ch),1fr))] gap-[1ch]">
                {tiles.filter((t) => !t.props.screen).map((t) => tile(t))}
            </div>
        </div>
    );
}
