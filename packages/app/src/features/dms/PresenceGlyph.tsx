import { presenceGlyph } from '@petal/protocol';
import { cn } from '@petal/ui';
import { presenceTone, usePresence } from '../../lib/presence';

export function PresenceGlyph({ userId, className }: { userId: string; className?: string }) {
    const { status } = usePresence(userId);
    return (
        <span
            className={cn('w-[1ch] shrink-0 text-center', presenceTone[status], className)}
            aria-label={status}
            title={status === 'dnd' ? 'do not disturb' : status}
        >
            {presenceGlyph[status]}
        </span>
    );
}
