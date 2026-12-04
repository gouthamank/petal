import { dmTitle, type Dm } from '@petal/protocol';
import { dmMembers } from '#app/lib/dms';
import { DM_PERMISSIONS } from '#app/lib/permissions';
import type { ChatTarget } from '#app/lib/target';

export function dmTarget(dm: Dm, meId: string): ChatTarget {
    return {
        channelId: dm.id,
        serverId: null,
        name: dmTitle(dm, meId),
        glyph: dm.kind === 'dm' ? '@' : '&',
        permissions: DM_PERMISSIONS,
        members: dmMembers(dm),
    };
}
