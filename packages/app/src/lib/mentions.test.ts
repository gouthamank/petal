import type { Member } from '@petal/protocol';
import { decodeMentions, encodeMentions, mentionQuery } from './mentions';

const m = (userId: string, name: string): Member => ({
    userId,
    name,
    username: name.toLowerCase().replace(/[^a-z0-9]/g, ''),
    roleIds: [],
    image: null,
    joinedAt: '2026-01-01T00:00:00.000Z',
});
const members = [m('u1', 'Olive Hart'), m('u2', 'June Park'), m('u3', 'June')];

it('turns @labels into tokens, preferring the longest match', () => {
    expect(encodeMentions('hey @June Park and @june, cc @Olive Hart', members)).toBe(
        'hey <@u2> and <@u3>, cc <@u1>',
    );
    expect(encodeMentions('mail me at a@June.com', members)).toBe('mail me at a@June.com');
    expect(encodeMentions('@olive hart!', members)).toBe('<@u1>!');
});

it('decodes tokens back to labels for editing', () => {
    expect(decodeMentions('hi <@u2>', (id) => (id === 'u2' ? 'June Park' : id))).toBe(
        'hi @June Park',
    );
});

it('finds the mention being typed at the caret', () => {
    expect(mentionQuery('hello @jun', 10)).toEqual({ start: 6, query: 'jun' });
    expect(mentionQuery('@', 1)).toEqual({ start: 0, query: '' });
    expect(mentionQuery('a@b', 3)).toBeNull();
    expect(mentionQuery('hello @jun there', 16)).toBeNull();
});
