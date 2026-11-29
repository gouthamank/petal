const palette = ['text-cyan', 'text-warn', 'text-magenta', 'text-blue', 'text-ok'];

export function nameColor(id: string, isMe = false): string {
    if (isMe) return 'text-accent';
    let h = 0;
    for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return palette[h % palette.length]!;
}
