import { strings } from '@petal/strings';
import { prefs, updatePrefs } from '#app/lib/prefs';

const s = strings.chat;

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
        .replace(/```[\s\S]*?```/g, s.codePreview)
        .replace(/[*_~`>#]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

const DEFAULT_REACTIONS = ['👍', '🌸', '😂', '❤️', '🎉', '👀', '🙏', '🔥'];
const QUICK_COUNT = DEFAULT_REACTIONS.length;

// Your recent reactions first, topped up with the defaults.
export const quickReactions = (recent: string[]) =>
    [...new Set([...recent, ...DEFAULT_REACTIONS])].slice(0, QUICK_COUNT);

export function rememberReaction(emoji: string) {
    const recent = prefs.get().recentReactions.filter((e) => e !== emoji);
    updatePrefs({ recentReactions: [emoji, ...recent].slice(0, QUICK_COUNT) });
}

export function ago(iso: string, now = Date.now()): string {
    const secs = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
    const unit = (template: string, size: number) =>
        template.replace('#', String(Math.floor(secs / size)));
    if (secs < 60) return s.ago.now;
    if (secs < 3600) return unit(s.ago.minutes, 60);
    if (secs < 86_400) return unit(s.ago.hours, 3600);
    return unit(s.ago.days, 86_400);
}

export function shortWhen(iso: string, now = new Date()): string {
    const at = new Date(iso);
    if (at.toDateString() === now.toDateString()) return time(iso);
    if (now.getTime() - at.getTime() < 6 * 86_400_000)
        return at.toLocaleDateString(undefined, { weekday: 'short' });
    return at.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
