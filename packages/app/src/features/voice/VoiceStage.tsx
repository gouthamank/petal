import { useQuery } from '@tanstack/react-query';
import type { Channel } from '@petal/protocol';
import { Box, Button, nameColor, Spinner } from '@petal/ui';
import { membersQuery } from '../../lib/queries';
import { useRealtime } from '../../lib/realtime';
import { useServices } from '../../lib/services';
import { joinVoice } from '../../voice/controller';
import { participants, voice } from '../../voice/store';
import { useMe } from '../shell/useMe';
import { VideoTile } from './VideoTile';

export function VoiceStage({ channel }: { channel: Channel }) {
    const { api } = useServices();
    const { socket } = useRealtime();
    const me = useMe();
    const v = voice.use();
    const here = participants.use()[channel.id] ?? [];
    const members = useQuery(membersQuery(api, channel.serverId)).data ?? [];
    const name = (userId: string) => {
        const m = members.find((x) => x.userId === userId);
        return m?.nickname ?? m?.name ?? 'someone';
    };
    const inCall = v.channelId === channel.id && v.status !== 'idle' && v.status !== 'error';

    if (!inCall) {
        return (
            <div className="m-auto flex w-full max-w-[60ch] animate-rise flex-col gap-4 px-[2ch]">
                <Box title={<span className="text-accent">♪ {channel.name}</span>}>
                    {here.length ? (
                        <ul className="mb-3">
                            {here.map((p) => (
                                <li key={p.userId} className="flex gap-[1ch]">
                                    <span className="text-ok">●</span>
                                    <span className={nameColor(p.userId, p.userId === me.id)}>
                                        {name(p.userId)}
                                    </span>
                                    <span className="text-dim">
                                        {[
                                            p.muted && 'muted',
                                            p.deafened && 'deafened',
                                            p.camera && 'camera',
                                            p.screen && 'sharing',
                                        ]
                                            .filter(Boolean)
                                            .join(' · ')}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="mb-3 text-dim">nobody is here yet.</p>
                    )}
                    <Button
                        variant="primary"
                        disabled={!socket || v.status === 'joining'}
                        onClick={() =>
                            socket && void joinVoice(socket, channel.id, channel.serverId)
                        }
                    >
                        {v.status === 'joining' ? 'joining…' : `join ♪ ${channel.name}`}
                    </Button>
                    {v.status === 'error' && v.error && (
                        <p className="mt-2 text-err">✗ {v.error}</p>
                    )}
                </Box>
            </div>
        );
    }

    if (v.status === 'joining') {
        return (
            <div className="m-auto text-dim">
                <Spinner /> connecting to ♪ {channel.name}…
            </div>
        );
    }

    const people = here.length
        ? here
        : [{ userId: me.id, muted: v.muted, deafened: v.deafened, camera: false, screen: false }];
    const screens = [
        ...(v.local.screen
            ? [
                  {
                      userId: me.id,
                      track: v.local.screen,
                      consumerId: undefined as string | undefined,
                  },
              ]
            : []),
        ...Object.entries(v.remotes).flatMap(([userId, m]) =>
            m.screen
                ? [
                      {
                          userId,
                          track: m.screen.track,
                          consumerId: m.screen.consumerId as string | undefined,
                      },
                  ]
                : [],
        ),
    ];

    return (
        <div className="flex min-h-0 flex-1 flex-col gap-[1ch] overflow-y-auto p-[2ch]">
            {screens.map((s) => (
                <VideoTile
                    key={`screen-${s.userId}`}
                    userId={s.userId}
                    name={name(s.userId)}
                    track={s.track}
                    screen
                    large
                    isMe={s.userId === me.id}
                />
            ))}
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,32ch),1fr))] gap-[1ch]">
                {people.map((p) => {
                    const isMe = p.userId === me.id;
                    const remote = v.remotes[p.userId];
                    return (
                        <VideoTile
                            key={p.userId}
                            userId={p.userId}
                            name={`${name(p.userId)}${isMe ? ' (you)' : ''}`}
                            track={isMe ? v.local.camera : remote?.camera?.track}
                            consumerId={isMe ? undefined : remote?.camera?.consumerId}
                            mirror={isMe}
                            muted={isMe ? v.muted : p.muted}
                            deafened={isMe ? v.deafened : p.deafened}
                            volume={v.speaking[p.userId]}
                            isMe={isMe}
                        />
                    );
                })}
            </div>
        </div>
    );
}
