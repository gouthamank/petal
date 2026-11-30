import { strings } from '@petal/strings';
import { Spinner } from '@petal/ui';
import { Content, rich } from '#app/lib/rich';
import { typing } from '#app/lib/typing';

const s = strings.chat.typing;

export function TypingLine({ channelId }: { channelId: string }) {
    const names = Object.values(typing.use()[channelId] ?? {}).map((u) => u.name);
    const text =
        names.length === 0
            ? null
            : names.length === 1
              ? rich(s.one, { name: <Content>{names[0]}</Content> })
              : names.length === 2
                ? rich(s.two, {
                      first: <Content>{names[0]}</Content>,
                      second: <Content>{names[1]}</Content>,
                  })
                : s.many;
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
