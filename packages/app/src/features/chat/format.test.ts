import { fileSize, plainText } from './format';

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
