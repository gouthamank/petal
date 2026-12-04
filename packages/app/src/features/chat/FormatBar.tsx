import type { ReactNode } from 'react';
import { strings } from '@petal/strings';
import { cn, Icon } from '@petal/ui';
import type { Format } from './formatting';

const s = strings.chat.composer;

const BAR: Array<{ kind: Format; glyph: ReactNode; label: string }> = [
    { kind: 'bold', glyph: 'B', label: strings.chat.formatting.rows.bold.label },
    { kind: 'italic', glyph: 'I', label: strings.chat.formatting.rows.italic.label },
    { kind: 'strike', glyph: 'S', label: strings.chat.formatting.rows.strike.label },
    { kind: 'code', glyph: '`', label: strings.chat.formatting.rows.code.label },
    { kind: 'link', glyph: <Icon name="link" />, label: strings.chat.formatting.rows.link.label },
    { kind: 'quote', glyph: '>', label: strings.chat.formatting.rows.quote.label },
];

// Phones only: shown while text is selected, since there are no shortcut keys to reach for.
export function FormatBar({ onFormat }: { onFormat(kind: Format): void }) {
    return (
        <div
            role="toolbar"
            aria-label={s.formatBar}
            className="mb-1.5 flex animate-rise gap-1 overflow-x-auto"
        >
            {BAR.map((b) => (
                <button
                    key={b.kind}
                    type="button"
                    aria-label={b.label}
                    // Keeps the selection and the keyboard; a focus change would drop both.
                    onPointerDown={(e) => e.preventDefault()}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => onFormat(b.kind)}
                    className={cn(
                        'grid h-[40px] min-w-[44px] place-items-center rounded-box border border-line text-fg normal-case outline-none hover:bg-bg-2 active:bg-select',
                        b.kind === 'bold' && 'font-bold',
                        b.kind === 'italic' && 'italic',
                        b.kind === 'strike' && 'line-through',
                    )}
                >
                    {b.glyph}
                </button>
            ))}
        </div>
    );
}
