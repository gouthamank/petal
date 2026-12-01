import { fill, strings } from '@petal/strings';
import type { Dm } from '@petal/protocol';
import { ring, stopRinging } from '#app/lib/calls';
import { dmKeys, removeDm, upsertDm } from '#app/lib/dms';
import { notify } from '#app/lib/notify';
import { setPresence } from '#app/lib/presence';
import { endVoice, moveVoice, syncModeration } from '#app/voice/controller';
import { setParticipants, voice } from '#app/voice/store';
import { keys } from '#app/lib/queries';
import { flash } from '#app/lib/status';
import { named } from '#app/lib/rich';
import type { EventContext } from './context';

const s = strings.alerts;

export function registerCallEvents(ctx: EventContext) {
    const { socket, qc, router, platform, meId, params, openChannel, avatarFor, memberName } = ctx;
    socket.on('voice:participants', ({ channelId, participants: list }) => {
        setParticipants(channelId, list);
        if (voice.get().channelId === channelId)
            syncModeration(list.find((p) => p.userId === meId));
        if (!list.length || list.some((p) => p.userId === meId)) stopRinging(channelId);
    });
    socket.on('presence', (entry) => {
        setPresence(entry);
        if (entry.userId === meId) void qc.invalidateQueries({ queryKey: keys.me });
    });
    socket.on('dm:upserted', (dm) => {
        if (qc.getQueryData<Dm[]>(dmKeys.list)) upsertDm(qc, dm);
        else void qc.invalidateQueries({ queryKey: dmKeys.list });
    });
    socket.on('dm:removed', ({ channelId }) => {
        removeDm(qc, channelId);
        stopRinging(channelId);
        if (params().channelId === channelId) void router.navigate({ to: '/' });
    });
    socket.on('call:ring', (call) => {
        if (call.userId === meId) return;
        ring(call);
        notify(platform, {
            title: fill(s.calling, { name: call.name }),
            body: s.callBody,
            tag: `call:${call.channelId}`,
            icon: avatarFor(call.channelId, call.userId),
            onClick: () => openChannel(call.channelId),
        });
    });
    socket.on('call:declined', ({ channelId, userId }) => {
        if (userId === meId) stopRinging(channelId);
        else flash(named(s.declined, { name: memberName(channelId, userId, s.someone) }));
    });
    socket.on('voice:ended', ({ reason }) => void endVoice(reason));
    socket.on('voice:moved', ({ channelId, serverId }) => {
        const viewing = params().channelId === voice.get().channelId;
        void moveVoice(socket, channelId, serverId);
        if (viewing)
            void router.navigate({
                to: '/servers/$serverId/$channelId',
                params: { serverId, channelId },
            });
    });
}
