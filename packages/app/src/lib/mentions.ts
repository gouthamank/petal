import { mentionToken, replaceMentions, type Member } from '@petal/protocol';

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const memberLabel = (m: Pick<Member, 'nickname' | 'name'>) => m.nickname ?? m.name;

export function encodeMentions(text: string, members: Member[]): string {
    const byLength = [...members].sort((a, b) => memberLabel(b).length - memberLabel(a).length);
    let out = text;
    for (const m of byLength) {
        for (const label of new Set([memberLabel(m), m.name])) {
            const pattern = new RegExp(`(^|[^\\w@])@${escapeRegExp(label)}(?![\\w])`, 'gi');
            out = out.replace(pattern, (_, lead: string) => `${lead}${mentionToken(m.userId)}`);
        }
    }
    return out;
}

export function decodeMentions(content: string, displayName: (userId: string) => string): string {
    return replaceMentions(content, (id) => `@${displayName(id)}`);
}

export function mentionQuery(text: string, caret: number): { start: number; query: string } | null {
    const match = text.slice(0, caret).match(/(^|\s)@([^\s@]*)$/);
    if (!match) return null;
    return { start: caret - match[2]!.length - 1, query: match[2]! };
}
