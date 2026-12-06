import { useQuery } from '@tanstack/react-query';
import type { Ack, ModerationAction, Participant } from '@petal/protocol';
import { strings } from '@petal/strings';
import { ActionMenu, Icon, IconButton, type Action } from '@petal/ui';
import { can, useServerPermissions } from '#app/lib/permissions';
import { membersQuery } from '#app/lib/queries';
import { useRealtime } from '#app/lib/realtime';
import { Content, rich } from '#app/lib/rich';
import { useServices } from '#app/lib/services';
import { flash } from '#app/lib/status';
import { useMe } from '#app/features/shell/useMe';
import { emitAck } from '#app/lib/socket';
import { useHasVolume, VolumeControls } from './VolumeControls';
import { errorMessage } from '#app/lib/errors';

const s = strings.voice.moderation;

// Empty when you can't moderate this person: yourself, someone at or above your role, or no voice rights.
export function useModerationActions(
    serverId: string,
    channelId: string,
    p: Participant,
): Action[][] {
    const { api } = useServices();
    const { socket } = useRealtime();
    const me = useMe();
    const perms = useServerPermissions(serverId);
    const member = useQuery(membersQuery(api, serverId)).data?.find((m) => m.userId === p.userId);
    if (!socket || p.userId === me.id) return [];
    if (!perms.outranks({ userId: p.userId, roleIds: member?.roleIds ?? [] })) return [];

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

    const send = async (request: Promise<Ack<unknown>>) => {
        const res = await request;
        if (!res.ok) flash(errorMessage(res.error), 'error');
    };
    const moderate = (action: ModerationAction) =>
        void send(emitAck(socket, 'voice:moderate', { channelId, userId: p.userId, action }));

    const voiceRights: Action[] = [];
    if (mute) {
        voiceRights.push({
            key: 'mute',
            icon: <Icon boxed name="mic" off />,
            label: p.serverMuted ? s.unmute : s.mute,
            onSelect: () => moderate(p.serverMuted ? 'unmute' : 'mute'),
        });
    }
    if (deafen) {
        voiceRights.push({
            key: 'deafen',
            icon: <Icon boxed name="headphones" off />,
            label: p.serverDeafened ? s.undeafen : s.deafen,
            onSelect: () => moderate(p.serverDeafened ? 'undeafen' : 'deafen'),
        });
    }
    const moving: Action[] = targets.map((c) => ({
        key: `move-${c.id}`,
        icon: '♪',
        label: rich(s.moveTo, { channel: <Content>{c.name}</Content> }),
        onSelect: () =>
            void send(emitAck(socket, 'voice:move', { userId: p.userId, channelId: c.id })),
    }));
    if (move) {
        moving.push({
            key: 'disconnect',
            icon: <Icon name="cross" />,
            tone: 'danger',
            label: s.disconnect,
            onSelect: () =>
                void send(emitAck(socket, 'voice:disconnect', { channelId, userId: p.userId })),
        });
    }
    return [voiceRights, moving].filter((g) => g.length > 0);
}

export function ModerationMenu({
    serverId,
    channelId,
    participant,
    name,
    className,
}: {
    serverId: string;
    channelId: string;
    participant: Participant;
    name: string;
    className?: string;
}) {
    const groups = useModerationActions(serverId, channelId, participant);
    const volume = useHasVolume(participant.userId, channelId);
    if (!groups.length && !volume) return null;
    return (
        <ActionMenu
            title={<Content>{name}</Content>}
            groups={groups}
            children={
                volume ? (
                    <VolumeControls userId={participant.userId} channelId={channelId} name={name} />
                ) : undefined
            }
            trigger={
                <IconButton label={s.actionsFor(name)} tabIndex={-1} className={className}>
                    ⋯
                </IconButton>
            }
        />
    );
}
