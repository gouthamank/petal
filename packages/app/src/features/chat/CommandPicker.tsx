import { strings } from '@petal/strings';
import { cn } from '@petal/ui';
import { rich } from '#app/lib/rich';
import type { matchCommands } from './commands';

const s = strings.chat.composer;

export function CommandPicker({
    matches,
    current,
    touch,
    onPick,
}: {
    matches: ReturnType<typeof matchCommands>;
    current: number;
    touch: boolean;
    // `focus` puts the caret back in the box; a touch ending keeps it there already.
    onPick(name: string, focus: boolean): void;
}) {
    return (
        <ul
            role="listbox"
            aria-label={s.commands}
            className="absolute right-[2ch] bottom-full left-[2ch] mb-1 animate-drop rounded-box border border-line bg-bg-2 py-1"
        >
            {matches.map((c, i) => (
                <li
                    key={c.name}
                    role="option"
                    aria-selected={i === current}
                    onMouseDown={(e) => {
                        e.preventDefault();
                        onPick(c.name, true);
                    }}
                    onTouchEnd={(e) => {
                        e.preventDefault();
                        onPick(c.name, false);
                    }}
                    className={cn(
                        'grid cursor-default grid-cols-[2ch_18ch_1fr] px-[1ch]',
                        touch
                            ? 'min-h-[44px] items-center hover:bg-bg-2 active:bg-select'
                            : i === current && 'bg-select',
                    )}
                >
                    <span className="text-accent">{!touch && i === current ? '›' : ''}</span>
                    <span className="text-accent">{c.usage}</span>
                    <span className="truncate text-dim">{c.hint}</span>
                </li>
            ))}
            {!touch && (
                <li className="border-t border-line px-[1ch] pt-1 text-dim">
                    {rich(s.commandKeys, { arrows: '↑↓' })}
                </li>
            )}
        </ul>
    );
}
