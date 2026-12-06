import { afterEach, describe } from 'vitest';
import { prefs, updatePrefs } from '#app/lib/prefs';
import { fileSize, plainText, quickReactions, rememberReaction } from './format';

it('flattens markdown for one-line previews', () => {
    expect(plainText('anyone up for **late night**?\n> quoted `code`')).toBe(
        'anyone up for late night? quoted code',
    );
    expect(plainText('plan:\n```js\nconst a = 1;\n```\ndone')).toBe('plan: [code] done');
});

it('formats file sizes', () => {
    expect(fileSize(512)).toBe('512 B');
    expect(fileSize(2048)).toBe('2 KB');
    expect(fileSize(5 * 1024 * 1024)).toBe('5.0 MB');
});

describe('quick reactions', () => {
    afterEach(() => updatePrefs({ recentReactions: [] }));

    it('leads with recent picks, newest first, and tops up with the defaults', () => {
        expect(quickReactions([])).toEqual(['👍', '🌸', '😂', '❤️', '🎉', '👀', '🙏', '🔥']);
        rememberReaction('🚀');
        rememberReaction('🌵');
        rememberReaction('🚀');
        const row = quickReactions(prefs.get().recentReactions);
        expect(row.slice(0, 3)).toEqual(['🚀', '🌵', '👍']);
        expect(row).toHaveLength(8);
        expect(new Set(row).size).toBe(8);
    });

    it('keeps no more recents than the row can show', () => {
        for (const e of ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣']) rememberReaction(e);
        expect(prefs.get().recentReactions).toHaveLength(8);
        expect(prefs.get().recentReactions[0]).toBe('9️⃣');
    });
});
