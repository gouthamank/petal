import type { Member } from '@petal/protocol';
import { strings } from '@petal/strings';
import { Avatar, cn } from '@petal/ui';
import { rich } from '#app/lib/rich';
import { useServices } from '#app/lib/services';

const s = strings.chat.composer;

export function MentionPicker({
    matches,
    current,
    touch,
    onPick,
}: {
    matches: Member[];
    current: number;
    touch: boolean;
    onPick(member: Member): void;
}) {
    const { api } = useServices();
    return (
        <ul
            role="listbox"
            aria-label={s.mentions}
            className="absolute right-[2ch] bottom-full left-[2ch] mb-1 animate-drop rounded-box border border-line bg-bg-2 py-1"
        >
            {matches.map((m, i) => (
                <li
                    key={m.userId}
                    role="option"
                    aria-selected={i === current}
                    onMouseDown={(e) => {
                        e.preventDefault();
                        onPick(m);
                    }}
                    // Ending the touch here keeps focus in the box, so the keyboard stays up.
                    onTouchEnd={(e) => {
                        e.preventDefault();
                        onPick(m);
                    }}
                    className={cn(
                        'flex cursor-default gap-[1ch] px-[1ch]',
                        touch
                            ? 'min-h-[44px] items-center gap-[1.5ch] hover:bg-bg-2 active:bg-select'
                            : i === current && 'bg-select',
                        touch && i === current && 'bg-select',
                    )}
                >
                    {touch ? (
                        <>
                            <span aria-hidden className="contents">
                                <Avatar name={m.name} src={api.assetUrl(m.image)} size={28} />
                            </span>
                            <span className="min-w-0 leading-tight">
                                <span className="petal-content block truncate text-fg">
                                    {m.name}
                                </span>
                                <span className="petal-content block truncate text-[0.9em] text-dim">
                                    @{m.username}
                                </span>
                            </span>
                        </>
                    ) : (
                        <>
                            <span className="w-[1ch] text-accent">{i === current ? '›' : ''}</span>
                            <span className="petal-content text-accent">@{m.name}</span>
                            <span className="petal-content ml-auto truncate text-dim">
                                @{m.username}
                            </span>
                        </>
                    )}
                </li>
            ))}
            {!touch && (
                <li className="border-t border-line px-[1ch] pt-1 text-dim">
                    {rich(s.mentionKeys, { arrows: '↑↓' })}
                </li>
            )}
        </ul>
    );
}
