import { useCallback } from 'react';
import { useRouter } from '@tanstack/react-router';
import type { ServerDetail } from '@petal/protocol';
import { sortChannels } from '../../lib/channels';
import { keys } from '../../lib/queries';
import { useServices } from '../../lib/services';

export function useChannelNav() {
    const { queryClient } = useServices();
    const router = useRouter();

    return useCallback(
        (move: number | 'first' | 'last') => {
            const params = router.state.matches.at(-1)?.params as {
                serverId?: string;
                channelId?: string;
            };
            if (!params.serverId) return;
            const detail = queryClient.getQueryData<ServerDetail>(keys.server(params.serverId));
            const channels = detail ? sortChannels(detail.channels) : [];
            if (!channels.length) return;
            const idx = channels.findIndex((c) => c.id === params.channelId);
            const target =
                move === 'first'
                    ? channels[0]!
                    : move === 'last'
                      ? channels.at(-1)!
                      : channels[(idx + move + channels.length) % channels.length]!;
            void router.navigate({
                to: '/servers/$serverId/$channelId',
                params: { serverId: params.serverId, channelId: target.id },
            });
        },
        [queryClient, router],
    );
}
