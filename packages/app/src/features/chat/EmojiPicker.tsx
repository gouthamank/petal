import { EmojiPicker as Picker } from 'frimousse';
import { strings } from '@petal/strings';
import { cn } from '@petal/ui';

const s = strings.chat.emoji;

// Served from Petal's own public folder (emojibase-data), so opening the picker contacts no third party.
const EMOJI_DATA = `${import.meta.env.BASE_URL}emoji`;

export function EmojiPicker({
    onPick,
    className,
}: {
    onPick(emoji: string): void;
    className?: string;
}) {
    return (
        <Picker.Root
            emojibaseUrl={EMOJI_DATA}
            columns={8}
            onEmojiSelect={({ emoji }) => onPick(emoji)}
            aria-label={s.label}
            className={cn(
                'isolate flex h-[22em] w-[calc(8*2.4em+2ch)] max-w-full flex-col',
                className,
            )}
        >
            <Picker.Search
                aria-label={s.search}
                placeholder={s.search}
                className="petal-input mx-[1ch] mt-[1ch] mb-1 rounded-box border border-line bg-bg px-[1ch] py-1 text-fg outline-none placeholder:text-dim focus:border-accent"
            />
            <Picker.Viewport className="relative flex-1 outline-none">
                <Picker.Loading className="absolute inset-0 grid place-items-center text-dim">
                    {s.loading}
                </Picker.Loading>
                <Picker.Empty className="absolute inset-0 grid place-items-center text-dim">
                    {s.empty}
                </Picker.Empty>
                <Picker.List
                    className="pb-1 select-none"
                    components={{
                        CategoryHeader: ({ category, ...props }) => (
                            <div {...props} className="bg-bg-2 px-[1ch] pt-2 pb-1 text-dim">
                                <span className="tui-only">── </span>
                                {category.label}
                            </div>
                        ),
                        Row: ({ children, ...props }) => (
                            <div {...props} className="scroll-my-1 px-[1ch]">
                                {children}
                            </div>
                        ),
                        Emoji: ({ emoji, ...props }) => (
                            <button
                                {...props}
                                className={cn(
                                    'grid size-[2.4em] place-items-center rounded-box text-[1.15em]',
                                    emoji.isActive && 'bg-select',
                                )}
                            >
                                {emoji.emoji}
                            </button>
                        ),
                    }}
                />
            </Picker.Viewport>
        </Picker.Root>
    );
}
