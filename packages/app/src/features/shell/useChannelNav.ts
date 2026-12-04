import { useCallback } from 'react';
import { useRouter } from '@tanstack/react-router';
import type { ChannelRead, Dm, ServerDetail } from '@petal/protocol';
import { strings } from '@petal/strings';
import { sortChannels } from '#app/lib/channels';
import { dmKeys, isDmUnread } from '#app/lib/dms';
import { keys } from '#app/lib/queries';
import { isUnread, readsKey } from '#app/lib/reads';
import { useServices } from '#app/lib/services';
import { flash } from '#app/lib/status';

// The next item after `current` (or from the top when there is none) that passes `wanted`, wrapping.
function nextWanted<T extends { id: string }>(
    list: T[],
    current: string | undefined,
    step: 1 | -1,
    wanted: (item: T) => boolean,
): T | undefined {
    const at = list.findIndex((item) => item.id === current);
    const start = at < 0 ? (step > 0 ? -1 : list.length) : at;
    for (let i = 1; i <= list.length; i++) {
        const item = list[(start + step * i + list.length * 2) % list.length]!;
        if (item.id !== current && wanted(item)) return item;
    }
    return undefined;
}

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

// Unread channels in the server you're in, or unread conversations anywhere else, in sidebar order.
export function useUnreadNav() {
    const { queryClient } = useServices();
    const router = useRouter();

    return useCallback(
        (step: 1 | -1) => {
            const params = router.state.matches.at(-1)?.params as {
                serverId?: string;
                channelId?: string;
            };
            if (params.serverId) {
                const serverId = params.serverId;
                const detail = queryClient.getQueryData<ServerDetail>(keys.server(serverId));
                const reads = queryClient.getQueryData<ChannelRead[]>(readsKey(serverId)) ?? [];
                const channels = detail ? sortChannels(detail.channels) : [];
                const target = nextWanted(channels, params.channelId, step, (c) =>
                    isUnread(reads.find((r) => r.channelId === c.id)),
                );
                if (!target) return flash(strings.shell.keys.noUnread);
                void router.navigate({
                    to: '/servers/$serverId/$channelId',
                    params: { serverId, channelId: target.id },
                });
                return;
            }
            const dms = queryClient.getQueryData<Dm[]>(dmKeys.list) ?? [];
            const target = nextWanted(dms, params.channelId, step, isDmUnread);
            if (!target) return flash(strings.shell.keys.noUnread);
            void router.navigate({ to: '/dm/$channelId', params: { channelId: target.id } });
        },
        [queryClient, router],
    );
}
