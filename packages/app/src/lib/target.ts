import type { Member, MemberRole } from '@petal/protocol';

export interface ChatTarget {
    channelId: string;
    serverId: string | null;
    name: string;
    glyph: '#' | '@' | '&';
    role: MemberRole | null;
    members: Member[];
}

export const targetLabel = (t: Pick<ChatTarget, 'glyph' | 'name'>) => `${t.glyph}${t.name}`;
