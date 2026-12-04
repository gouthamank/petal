import type { Participant } from '@petal/protocol';
import type { ChatTarget } from '#app/lib/target';
import { participants, voice } from '#app/voice/store';
import { useMe } from '#app/features/shell/useMe';
import { tileId, type TileId } from './stage';
import { type TileProps } from './VideoTile';

export interface Tile {
    id: TileId;
    props: TileProps;
    participant?: Participant;
}

export function useTiles(target: ChatTarget, name: (userId: string) => string): Tile[] {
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
