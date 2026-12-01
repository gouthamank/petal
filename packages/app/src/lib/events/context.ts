import { strings } from '@petal/strings';
import type { Member, ServerDetail, ServerSummary } from '@petal/protocol';
import { dmTitle, replaceMentions, type Message } from '@petal/protocol';
import { dmFor } from '#app/lib/dms';
import { prefs } from '#app/lib/prefs';
import { serverIdForChannel } from '#app/lib/reads';
import { keys } from '#app/lib/queries';
import type { PetalSocket } from '#app/lib/socket';
import type { QueryClient } from '@tanstack/react-query';
import type { useRouter } from '@tanstack/react-router';
import type { Api } from '#app/lib/api';
import type { Platform } from '#app/platform/types';

const s = strings.alerts;

export interface EventDeps {
    socket: PetalSocket;
    qc: QueryClient;
    api: Api;
    router: ReturnType<typeof useRouter>;
    platform: Platform;
    meId: string;
}

export type EventContext = ReturnType<typeof createEventContext>;

export function createEventContext(deps: EventDeps) {
    const { qc, api, router, meId } = deps;
    const updateDetail = (serverId: string, fn: (d: ServerDetail) => ServerDetail) =>
        qc.setQueryData<ServerDetail>(keys.server(serverId), (d) => (d ? fn(d) : d));
    const updateList = (fn: (list: ServerSummary[]) => ServerSummary[]) =>
        qc.setQueryData<ServerSummary[]>(keys.servers, (list) => (list ? fn(list) : list));
    const params = () =>
        router.state.matches.at(-1)?.params as { serverId?: string; channelId?: string };

    const quiet = () => qc.getQueryData<{ status: string } | null>(keys.me)?.status === 'dnd';
    const dmName = (channelId: string) => {
        const dm = dmFor(qc, channelId);
        return dm ? dmTitle(dm, meId) : s.conversation;
    };

    const openChannel = (channelId: string, threadId?: string | null) => {
        const serverId = serverIdForChannel(qc, channelId);
        const search = threadId ? { thread: threadId } : {};
        if (serverId) {
            void router.navigate({
                to: '/servers/$serverId/$channelId',
                params: { serverId, channelId },
                search,
            });
        } else {
            void router.navigate({ to: '/dm/$channelId', params: { channelId }, search });
        }
    };
    const openThread = () => (router.state.location.search as { thread?: string }).thread ?? null;
    const preview = (message: Message) =>
        !prefs.get().notificationContent
            ? s.hiddenBody
            : (message.content
                  ? replaceMentions(
                        message.content,
                        (id) => `@${memberName(message.channelId, id, s.someone)}`,
                    )
                  : message.attachments.length
                    ? s.files(message.attachments.length)
                    : ''
              ).slice(0, 140);

    const personFor = (channelId: string, userId: string) => {
        const dmUser = dmFor(qc, channelId)?.participants.find((p) => p.userId === userId);
        if (dmUser) return dmUser;
        const serverId = serverIdForChannel(qc, channelId);
        return serverId
            ? qc.getQueryData<Member[]>(keys.members(serverId))?.find((m) => m.userId === userId)
            : undefined;
    };
    const iconFrom = (image: string | null | undefined) => {
        const url = api.assetUrl(image ?? null);
        return url ? new URL(url, location.href).href : null;
    };
    const avatarFor = (channelId: string, userId: string | null) =>
        userId ? iconFrom(personFor(channelId, userId)?.image) : null;
    const memberName = (channelId: string, userId: string, fallback: string) =>
        personFor(channelId, userId)?.name ?? fallback;
    return {
        ...deps,
        updateDetail,
        updateList,
        params,
        quiet,
        dmName,
        openChannel,
        openThread,
        preview,
        personFor,
        iconFrom,
        avatarFor,
        memberName,
    };
}
