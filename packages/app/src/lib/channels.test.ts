import type { Channel } from '@petal/protocol';
import { moveChannel, sortChannels } from './channels';

const ch = (id: string, type: Channel['type'], position: number): Channel => ({
    id,
    serverId: 's',
    type,
    name: id,
    topic: null,
    position,
});

const channels = [
    ch('v1', 'voice', 0),
    ch('t2', 'text', 1),
    ch('t1', 'text', 0),
    ch('t3', 'text', 2),
];

it('sorts text before voice, then by position', () => {
    expect(sortChannels(channels).map((c) => c.id)).toEqual(['t1', 't2', 't3', 'v1']);
});

it('moves a channel within its section and renumbers positions', () => {
    const moved = moveChannel(channels, 't3', 't1')!;
    expect(moved.map((c) => [c.id, c.position])).toEqual([
        ['t3', 0],
        ['t1', 1],
        ['t2', 2],
        ['v1', 0],
    ]);
});

it('refuses moves across sections or onto itself', () => {
    expect(moveChannel(channels, 't1', 'v1')).toBeNull();
    expect(moveChannel(channels, 't1', 't1')).toBeNull();
});
