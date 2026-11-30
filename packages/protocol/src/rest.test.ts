import { describe, expect, it } from 'vitest';
import { suggestUsername, updateMeInput, usernameSchema } from './rest';

describe('usernames', () => {
    it('normalises case and accepts letters, numbers, dots and underscores', () => {
        expect(usernameSchema.parse('  Ada.Lovelace_1 ')).toBe('ada.lovelace_1');
    });

    it('rejects bad shapes', () => {
        for (const bad of [
            'ab',
            'a'.repeat(33),
            'has space',
            'émile',
            '.ada',
            'ada.',
            'a..b',
            'ad@',
        ]) {
            expect(usernameSchema.safeParse(bad).success, bad).toBe(false);
        }
    });

    it('suggests a valid username from any name', () => {
        for (const name of ['Olive Hart', 'Émile Zola', 'x', '...', '李雷', 'a'.repeat(60)]) {
            const suggestion = suggestUsername(name);
            expect(usernameSchema.safeParse(suggestion).success, `${name} -> ${suggestion}`).toBe(
                true,
            );
        }
        expect(suggestUsername('Olive Hart')).toBe('olivehart');
    });

    it('needs at least one field to update', () => {
        expect(updateMeInput.safeParse({}).success).toBe(false);
        expect(updateMeInput.safeParse({ username: 'olive' }).success).toBe(true);
    });
});
