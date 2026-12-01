import type { Ready, ServerDetail } from '@petal/protocol';
import type { VoiceService } from '#server/voice/service';
import type { DmService } from './dms';
import type { FriendService } from './friends';
import type { MessageService } from './messages';
import type { PermissionService } from './permissions';
import type { PresenceService } from './presence';
import { toChannel, toRole, toServer } from './servers';

export function createSnapshotService(deps: {
    permissions: PermissionService;
    messages: MessageService;
    dms: DmService;
    friends: FriendService;
    presence: PresenceService;
    voice: VoiceService;
}) {
    const { permissions, messages, dms, friends, presence, voice } = deps;

    return {
        visibleFor: (userId: string) => permissions.visibleForUser(userId),

        async readyFor(
            userId: string,
            visible: Awaited<ReturnType<PermissionService['visibleForUser']>>,
            versions: Pick<Ready, 'serverVersion' | 'protocol' | 'minProtocol'>,
        ): Promise<Ready> {
            const servers: ServerDetail[] = visible.map((v) => ({
                server: toServer(v.server),
                roles: v.access.roles.map(toRole),
                channels: v.channels.map(toChannel),
                permissions: { server: v.access.permissions, channels: v.permissions },
            }));
            const channelIds = visible.flatMap((v) => v.channels.map((c) => c.id));
            const [dmList, reads, friendList, presenceList, dmIds] = await Promise.all([
                dms.list(userId),
                messages.readsFor(userId, channelIds),
                friends.list(userId),
                presence.snapshotFor(userId),
                dms.channelIdsFor(userId),
            ]);
            return {
                ...versions,
                servers,
                dms: dmList,
                reads,
                friends: friendList,
                presence: presenceList,
                voice: await voice.snapshot([...channelIds, ...dmIds]),
            };
        },
    };
}

export type SnapshotService = ReturnType<typeof createSnapshotService>;
