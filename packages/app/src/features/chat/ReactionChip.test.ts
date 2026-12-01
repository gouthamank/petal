import { expect, it } from 'vitest';
import { reactorSummary } from './ReactionChip';

it('names up to three people and counts the rest', () => {
    expect(reactorSummary([], true, '🌸')).toBe('You reacted with 🌸');
    expect(reactorSummary(['Olive'], false, '🌸')).toBe('Olive reacted with 🌸');
    expect(reactorSummary(['Olive', 'Bea'], true, '🌸')).toBe(
        'Olive, Bea, and you reacted with 🌸',
    );
    expect(reactorSummary(['Olive', 'Bea', 'Cy', 'June'], true, '🌸')).toBe(
        'Olive, Bea, and 3 others reacted with 🌸',
    );
});
