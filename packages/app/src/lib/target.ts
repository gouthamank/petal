import type { Member } from '@petal/protocol';

export interface ChatTarget {
    channelId: string;
    serverId: string | null;
    name: string;
    glyph: '#' | '@' | '&';
    permissions: number;
    members: Member[];
}

export const targetLabel = (t: Pick<ChatTarget, 'glyph' | 'name'>) => `${t.glyph}${t.name}`;
