import type { KeyboardEvent } from 'react';
import { strings } from '@petal/strings';
import { cn } from '@petal/ui';
import type { ChatMessage } from '#app/lib/messages';
import { activeLayout, layoutsFor, prefs, updatePrefs, type MessageLayout } from '#app/lib/prefs';
import { MessageLine } from '#app/features/chat/MessageLine';
import { MessageRun } from '#app/features/chat/MessageRun';
import { ME, sample, sampleLineProps as lineProps } from '#app/features/chat/samples';

// A stand-in picture drawn inline, so the cards show what an image looks like without loading a file.
const MINT = `data:image/svg+xml,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90">' +
        '<rect width="160" height="90" fill="#a9cba1"/>' +
        '<g fill="#4f8a55"><ellipse cx="62" cy="52" rx="10" ry="22" transform="rotate(-35 62 52)"/>' +
        '<ellipse cx="96" cy="50" rx="10" ry="22" transform="rotate(35 96 50)"/>' +
        '<ellipse cx="80" cy="36" rx="9" ry="20"/></g></svg>',
)}`;

const runs: ChatMessage[][] = [
    [
        sample('p1', 'june', 'swap is on saturday 🌿', 0),
        sample('p2', 'june', `bring cuttings, <@${ME}>?`, 1, {
            mentions: [ME],
            reactions: [{ emoji: '🌸', userIds: [ME] }],
        }),
    ],
    [
        sample('p3', ME, 'basil and mint, **lots** of mint', 2, {
            attachments: [
                { id: 'p3a', name: 'mint.png', size: 48_213, mime: 'image/png', url: MINT },
            ],
        }),
    ],
];

const s = strings.settings.messages;
const allLayouts: MessageLayout[] = ['tree', 'grouped', 'boxed', 'inline'];

// Follows the image previews setting: the picture shows inline when it's on and as a file when it's off.
function Preview({ layout, showPreviews }: { layout: MessageLayout; showPreviews: boolean }) {
    if (layout === 'inline') {
        return runs
            .flat()
            .map((m) => (
                <MessageLine
                    key={m.id}
                    message={m}
                    layout="inline"
                    {...lineProps}
                    showPreviews={showPreviews}
                />
            ));
    }
    return runs.map((run) => (
        <MessageRun
            key={run[0]!.id}
            messages={run}
            layout={layout}
            {...lineProps}
            showPreviews={showPreviews}
        />
    ));
}

export function MessageLayoutPicker() {
    const p = prefs.use();
    const current = activeLayout(p);
    const options = allLayouts
        .filter((value) => layoutsFor(p.skin).includes(value))
        .map((value) => ({ value, label: s.layouts[value] }));
    const pick = (value: MessageLayout) => updatePrefs({ messageLayout: value });
    const onKey = (e: KeyboardEvent, index: number) => {
        const step =
            e.key === 'ArrowRight' || e.key === 'ArrowDown'
                ? 1
                : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
                  ? -1
                  : 0;
        if (step) {
            e.preventDefault();
            pick(options[(index + step + options.length) % options.length]!.value);
        } else if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            pick(options[index]!.value);
        }
    };

    return (
        <div
            role="radiogroup"
            aria-label={s.layout}
            className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,34ch),1fr))] gap-[2ch]"
        >
            {options.map((o, i) => {
                const selected = o.value === current;
                return (
                    <div
                        key={o.value}
                        role="radio"
                        aria-checked={selected}
                        aria-label={o.label}
                        tabIndex={selected ? 0 : -1}
                        onClick={() => pick(o.value)}
                        onKeyDown={(e) => onKey(e, i)}
                        className={cn(
                            'flex cursor-pointer flex-col overflow-hidden rounded-box border outline-none transition-colors',
                            selected
                                ? 'border-accent'
                                : 'border-line hover:border-dim focus-visible:border-accent',
                        )}
                    >
                        <span className="flex items-baseline gap-[1ch] border-b border-line px-[1ch] py-0.5">
                            <span className={selected ? 'text-accent' : 'text-dim'}>
                                {selected ? '●' : '○'}
                            </span>
                            <span className={cn(selected && 'font-bold text-fg')}>{o.label}</span>
                        </span>
                        <div inert className="bg-bg pt-1 pb-2 text-[0.85em]">
                            <Preview layout={o.value} showPreviews={p.imagePreviews} />
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
