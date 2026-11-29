import { Spinner } from '@petal/ui';
import { typing } from '../../lib/typing';

export function TypingLine({ channelId }: { channelId: string }) {
    const names = Object.values(typing.use()[channelId] ?? {}).map((u) => u.name);
    const text =
        names.length === 0
            ? ''
            : names.length === 1
              ? `${names[0]} is typing`
              : names.length === 2
                ? `${names[0]} and ${names[1]} are typing`
                : 'several people are typing';
    return (
        <div className="h-[1.55em] px-[2ch] text-dim" aria-live="polite">
            {text && (
                <span className="animate-fade-in">
                    <Spinner /> {text}
                </span>
            )}
        </div>
    );
}
