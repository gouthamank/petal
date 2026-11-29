export const time = (iso: string) =>
    new Date(iso).toLocaleTimeString(undefined, {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    });

export function fileSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function plainText(markdown: string): string {
    return markdown
        .replace(/```[\s\S]*?```/g, '[code]')
        .replace(/[*_~`>#]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

export const QUICK_REACTIONS = ['👍', '🌸', '😂', '❤️', '🎉', '👀', '🙏', '🔥'];

export function ago(iso: string, now = Date.now()): string {
    const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.floor(s / 60)}m ago`;
    if (s < 86_400) return `${Math.floor(s / 3600)}h ago`;
    return `${Math.floor(s / 86_400)}d ago`;
}
