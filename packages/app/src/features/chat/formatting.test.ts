import { apply, format, formatForKey, type Format } from './formatting';

function run(kind: Format, marked: string) {
    const start = marked.indexOf('[');
    const end = marked.indexOf(']') - 1;
    const value = marked.replace('[', '').replace(']', '');
    const edit = format(kind, value, start, end);
    const next = apply(value, edit);
    const [s, e] = edit.selection;
    return `${next.slice(0, s)}[${next.slice(s, e)}]${next.slice(e)}`;
}

it('wraps the selection and keeps it selected', () => {
    expect(run('bold', 'make [this] loud')).toBe('make **[this]** loud');
    expect(run('italic', '[soft]')).toBe('_[soft]_');
    expect(run('strike', 'a [b] c')).toBe('a ~~[b]~~ c');
    expect(run('code', 'run [ls -la] now')).toBe('run `[ls -la]` now');
});

it('puts the caret between markers when nothing is selected', () => {
    expect(run('bold', 'say []')).toBe('say **[]**');
});

it('unwraps when pressed again, whether the markers are inside or around the selection', () => {
    expect(run('bold', 'make **[this]** loud')).toBe('make [this] loud');
    expect(run('bold', 'make [**this**] loud')).toBe('make [this] loud');
    expect(run('code', '`[x]`')).toBe('[x]');
});

it('turns a multi-line selection into a code block and back', () => {
    const block = run('code', 'see\n[a = 1\nb = 2]\ndone');
    expect(block).toBe('see\n```\n[a = 1\nb = 2]\n```\ndone');
    expect(run('code', 'see\n[```\na = 1\nb = 2\n```]\ndone')).toBe('see\n[a = 1\nb = 2]\ndone');
});

it('quotes whole lines and unquotes them', () => {
    expect(run('quote', 'first\nsec[ond\nthi]rd')).toBe('first\n[> second\n> third]');
    expect(run('quote', '[> one\n> two]')).toBe('[one\ntwo]');
});

it('builds a link with the url selected, or wraps a pasted url', () => {
    expect(run('link', 'see [docs]')).toBe('see [docs]([url])');
    expect(run('link', '[https://petal.app]')).toBe('[[]](https://petal.app)');
});

it('maps shortcuts to formats', () => {
    const key = (code: string, extra: Partial<Parameters<typeof formatForKey>[0]> = {}) =>
        formatForKey({
            code,
            ctrlKey: true,
            metaKey: false,
            shiftKey: false,
            altKey: false,
            ...extra,
        });
    expect(key('KeyB')).toBe('bold');
    expect(key('KeyI')).toBe('italic');
    expect(key('KeyE')).toBe('code');
    expect(key('KeyX', { shiftKey: true })).toBe('strike');
    expect(key('Period', { shiftKey: true })).toBe('quote');
    expect(key('KeyK', { shiftKey: true })).toBe('link');
    expect(key('KeyK')).toBeNull();
    expect(key('KeyB', { ctrlKey: false })).toBeNull();
    expect(key('KeyB', { ctrlKey: false, metaKey: true })).toBe('bold');
});
