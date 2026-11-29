import { useQuery } from '@tanstack/react-query';
import { dmTitle } from '@petal/protocol';
import { dmsQuery } from '#app/lib/dms';
import { membersQuery, serverQuery } from '#app/lib/queries';
import { useServices } from '#app/lib/services';
import { voice } from '#app/voice/store';
import { useMe } from '#app/features/shell/useMe';

export function useCallInfo() {
    const { api } = useServices();
    const me = useMe();
    const v = voice.use();
    const serverId = v.serverId ?? '';
    const detail = useQuery({ ...serverQuery(api, serverId), enabled: !!serverId }).data;
    const members = useQuery({ ...membersQuery(api, serverId), enabled: !!serverId }).data;
    const dm = useQuery({ ...dmsQuery(api), enabled: !serverId }).data?.find(
        (d) => d.id === v.channelId,
    );
    if (dm) {
        return {
            title: `☏ ${dmTitle(dm, me.id)}`,
            place: dm.kind === 'dm' ? 'direct call' : 'group call',
            name: (id?: string) =>
                dm.participants.find((p) => p.userId === id)?.name ?? id?.slice(0, 6) ?? '?',
        };
    }
    return {
        title: `♪ ${detail?.channels.find((c) => c.id === v.channelId)?.name ?? 'voice'}`,
        place: detail?.server.name ?? '',
        name: (id?: string) => {
            const m = members?.find((x) => x.userId === id);
            return m?.nickname ?? m?.name ?? id?.slice(0, 6) ?? '?';
        },
    };
}
