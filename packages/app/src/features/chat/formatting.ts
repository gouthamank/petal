export interface Edit {
    from: number;
    to: number;
    insert: string;
    selection: [number, number];
}

export type Format = 'bold' | 'italic' | 'strike' | 'code' | 'quote' | 'link';

const markers = { bold: '**', italic: '_', strike: '~~', code: '`' } as const;
const FENCE = '```';

function lineBounds(value: string, start: number, end: number): [number, number] {
    const from = value.lastIndexOf('\n', start - 1) + 1;
    const stop = value.indexOf('\n', end > start && value[end - 1] === '\n' ? end - 1 : end);
    return [from, stop === -1 ? value.length : stop];
}

export function wrap(value: string, start: number, end: number, marker: string): Edit {
    const m = marker.length;
    const selected = value.slice(start, end);
    if (value.slice(start - m, start) === marker && value.slice(end, end + m) === marker) {
        return { from: start - m, to: end + m, insert: selected, selection: [start - m, end - m] };
    }
    if (selected.length >= 2 * m && selected.startsWith(marker) && selected.endsWith(marker)) {
        const inner = selected.slice(m, -m);
        return { from: start, to: end, insert: inner, selection: [start, start + inner.length] };
    }
    return {
        from: start,
        to: end,
        insert: `${marker}${selected}${marker}`,
        selection: [start + m, end + m],
    };
}

export function quote(value: string, start: number, end: number): Edit {
    const [from, to] = lineBounds(value, start, end);
    const lines = value.slice(from, to).split('\n');
    const quoted = lines.every((l) => l.startsWith('>'));
    const next = lines.map((l) => (quoted ? l.replace(/^> ?/, '') : `> ${l}`)).join('\n');
    return { from, to, insert: next, selection: [from, from + next.length] };
}

export function codeBlock(value: string, start: number, end: number): Edit {
    const [from, to] = lineBounds(value, start, end);
    const block = value.slice(from, to);
    const open = `${FENCE}\n`;
    const close = `\n${FENCE}`;
    if (
        block.startsWith(open) &&
        block.endsWith(close) &&
        block.length >= open.length + close.length
    ) {
        const inner = block.slice(open.length, -close.length);
        return { from, to, insert: inner, selection: [from, from + inner.length] };
    }
    if (start === end && !block) {
        return {
            from,
            to,
            insert: `${open}${close}`,
            selection: [from + open.length, from + open.length],
        };
    }
    const insert = `${open}${block}${close}`;
    return { from, to, insert, selection: [from + open.length, from + open.length + block.length] };
}

export function link(value: string, start: number, end: number): Edit {
    const selected = value.slice(start, end);
    if (/^https?:\/\/\S+$/.test(selected)) {
        return {
            from: start,
            to: end,
            insert: `[](${selected})`,
            selection: [start + 1, start + 1],
        };
    }
    const insert = `[${selected}](url)`;
    const url = start + selected.length + 3;
    return { from: start, to: end, insert, selection: [url, url + 3] };
}

export function format(kind: Format, value: string, start: number, end: number): Edit {
    switch (kind) {
        case 'quote':
            return quote(value, start, end);
        case 'link':
            return link(value, start, end);
        case 'code':
            return value.slice(start, end).includes('\n')
                ? codeBlock(value, start, end)
                : wrap(value, start, end, markers.code);
        default:
            return wrap(value, start, end, markers[kind]);
    }
}

export function apply(value: string, edit: Edit): string {
    return value.slice(0, edit.from) + edit.insert + value.slice(edit.to);
}

export function formatForKey(e: {
    code: string;
    ctrlKey: boolean;
    metaKey: boolean;
    shiftKey: boolean;
    altKey: boolean;
}): Format | null {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return null;
    if (!e.shiftKey) {
        if (e.code === 'KeyB') return 'bold';
        if (e.code === 'KeyI') return 'italic';
        if (e.code === 'KeyE') return 'code';
        return null;
    }
    if (e.code === 'KeyX') return 'strike';
    if (e.code === 'Period') return 'quote';
    if (e.code === 'KeyK') return 'link';
    return null;
}
