import { presenceGlyph } from '@petal/protocol';
import { strings } from '@petal/strings';
import { cn } from '@petal/ui';
import { presenceTone, usePresence } from '#app/lib/presence';

export function PresenceGlyph({ userId, className }: { userId: string; className?: string }) {
    const { status } = usePresence(userId);
    return (
        <span
            className={cn('w-[1ch] shrink-0 text-center', presenceTone[status], className)}
            aria-label={strings.dms.status[status]}
            title={strings.dms.status[status]}
        >
            {presenceGlyph[status]}
        </span>
    );
}
