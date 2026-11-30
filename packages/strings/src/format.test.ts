import { expect, it } from 'vitest';
import { fill, list, plural } from './format';

it('picks the plural form and fills the count', () => {
    const replies = { one: '# reply', other: '# replies' };
    expect(plural(1, replies)).toBe('1 reply');
    expect(plural(0, replies)).toBe('0 replies');
    expect(plural(3, replies)).toBe('3 replies');
});

it('fills placeholders in plain text', () => {
    expect(fill('{name} is calling', { name: 'June' })).toBe('June is calling');
    expect(fill('{missing} stays', {})).toBe('{missing} stays');
});

it('joins names into a sentence', () => {
    expect(list(['Ada'])).toBe('Ada');
    expect(list(['Ada', 'June', 'Kit'])).toBe('Ada, June, and Kit');
});
