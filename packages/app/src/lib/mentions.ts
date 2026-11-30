import { mentionToken, replaceMentions, type Member } from '@petal/protocol';

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function encodeMentions(text: string, members: Member[]): string {
    const byLength = [...members].sort((a, b) => b.name.length - a.name.length);
    let out = text;
    for (const m of byLength) {
        const pattern = new RegExp(`(^|[^\\w@])@${escapeRegExp(m.name)}(?![\\w])`, 'gi');
        out = out.replace(pattern, (_, lead: string) => `${lead}${mentionToken(m.userId)}`);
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
