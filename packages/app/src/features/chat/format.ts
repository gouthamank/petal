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
