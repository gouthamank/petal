import { useQuery } from '@tanstack/react-query';
import type { Ack, ModerationAction, Participant } from '@petal/protocol';
import { strings } from '@petal/strings';
import { IconButton, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@petal/ui';
import { can, useServerPermissions } from '#app/lib/permissions';
import { membersQuery } from '#app/lib/queries';
import { useRealtime } from '#app/lib/realtime';
import { Content, rich } from '#app/lib/rich';
import { useServices } from '#app/lib/services';
import { flash } from '#app/lib/status';
import { useMe } from '#app/features/shell/useMe';
import { emitAck } from '#app/lib/socket';

const s = strings.voice.moderation;

export function ModerationMenu({
    serverId,
    channelId,
    participant: p,
    name,
    className,
}: {
    serverId: string;
    channelId: string;
    participant: Participant;
    name: string;
    className?: string;
}) {
    const { api } = useServices();
    const { socket } = useRealtime();
    const me = useMe();
    const perms = useServerPermissions(serverId);
    const member = useQuery(membersQuery(api, serverId)).data?.find((m) => m.userId === p.userId);
    if (!socket || p.userId === me.id) return null;
    if (!perms.outranks({ userId: p.userId, roleIds: member?.roleIds ?? [] })) return null;

    const bits = perms.channel(channelId);
    const mute = can(bits, 'muteMembers');
    const deafen = can(bits, 'deafenMembers');
    const move = can(bits, 'moveMembers');
    const targets = move
        ? perms.detail.channels.filter(
              (c) =>
                  c.type === 'voice' && c.id !== channelId && can(perms.channel(c.id), 'connect'),
          )
        : [];
    if (!mute && !deafen && !move) return null;

    const send = async (request: Promise<Ack<unknown>>) => {
        const res = await request;
        if (!res.ok) flash(res.error.message, 'error');
    };
    const moderate = (action: ModerationAction) =>
        void send(emitAck(socket, 'voice:moderate', { channelId, userId: p.userId, action }));

    return (
        <Menu>
            <MenuTrigger asChild>
                <IconButton label={s.actionsFor(name)} className={className}>
                    ⋯
                </IconButton>
            </MenuTrigger>
            <MenuContent align="end">
                {mute && (
                    <MenuItem icon="⊘" onSelect={() => moderate(p.serverMuted ? 'unmute' : 'mute')}>
                        {p.serverMuted ? s.unmute : s.mute}
                    </MenuItem>
                )}
                {deafen && (
                    <MenuItem
                        icon="⊗"
                        onSelect={() => moderate(p.serverDeafened ? 'undeafen' : 'deafen')}
                    >
                        {p.serverDeafened ? s.undeafen : s.deafen}
                    </MenuItem>
                )}
                {move && (mute || deafen) && <MenuSeparator />}
                {targets.map((c) => (
                    <MenuItem
                        key={c.id}
                        icon="♪"
                        onSelect={() =>
                            void send(
                                emitAck(socket, 'voice:move', {
                                    userId: p.userId,
                                    channelId: c.id,
                                }),
                            )
                        }
                    >
                        {rich(s.moveTo, { channel: <Content>{c.name}</Content> })}
                    </MenuItem>
                ))}
                {move && (
                    <MenuItem
                        tone="danger"
                        icon="✗"
                        onSelect={() =>
                            void send(
                                emitAck(socket, 'voice:disconnect', {
                                    channelId,
                                    userId: p.userId,
                                }),
                            )
                        }
                    >
                        {s.disconnect}
                    </MenuItem>
                )}
            </MenuContent>
        </Menu>
    );
}
