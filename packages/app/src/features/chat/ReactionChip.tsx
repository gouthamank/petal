import { useRef, useState, type PointerEvent } from 'react';
import type { Reaction } from '@petal/protocol';
import { list, strings } from '@petal/strings';
import { cn, Sheet, Tooltip } from '@petal/ui';

const t = strings.chat.message;
const LONG_PRESS_MS = 450;
const NAMED = 3;

export function reactorSummary(names: string[], youReacted: boolean, emoji: string) {
    if (!names.length && youReacted) return t.reactedByYou(emoji);
    const everyone = youReacted ? [...names, t.reactionYou] : names;
    const shown =
        everyone.length > NAMED
            ? [...everyone.slice(0, NAMED - 1), t.reactionOthers(everyone.length - (NAMED - 1))]
            : everyone;
    return t.reactedBy(list(shown), emoji);
}

export function ReactionChip({
    reaction,
    meId,
    disabled,
    nameOf,
    onToggle,
}: {
    reaction: Reaction;
    meId: string;
    disabled: boolean;
    nameOf(userId: string): string;
    onToggle(): void;
}) {
    const [listing, setListing] = useState(false);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const pressed = useRef(false);
    const reacted = reaction.userIds.includes(meId);
    const others = reaction.userIds.filter((id) => id !== meId).map(nameOf);
    const summary = reactorSummary(others, reacted, reaction.emoji);

    const cancel = () => {
        if (timer.current) clearTimeout(timer.current);
        timer.current = null;
    };
    // Touch has no hover, and a tap toggles the reaction, so holding the chip lists who reacted.
    const down = (e: PointerEvent<HTMLButtonElement>) => {
        if (e.pointerType !== 'touch') return;
        pressed.current = false;
        timer.current = setTimeout(() => {
            pressed.current = true;
            setListing(true);
        }, LONG_PRESS_MS);
    };

    return (
        <>
            <Tooltip content={summary}>
                <button
                    type="button"
                    aria-pressed={reacted}
                    aria-label={`${reaction.emoji} ${reaction.userIds.length}, ${summary}`}
                    disabled={disabled}
                    onPointerDown={down}
                    onPointerUp={cancel}
                    onPointerLeave={cancel}
                    onPointerCancel={cancel}
                    onContextMenu={(e) => e.preventDefault()}
                    onClick={() => {
                        if (pressed.current) {
                            pressed.current = false;
                            return;
                        }
                        onToggle();
                    }}
                    className={cn(
                        'animate-fade-in rounded-[4px] border px-[0.5ch] outline-none select-none max-[640px]:min-h-[32px] max-[640px]:min-w-[44px] max-[640px]:rounded-full max-[640px]:px-[1.5ch]',
                        reacted
                            ? 'border-accent text-accent'
                            : 'border-line text-dim hover:text-fg',
                    )}
                >
                    {reaction.emoji} {reaction.userIds.length}
                </button>
            </Tooltip>
            <Sheet open={listing} onOpenChange={setListing} title={t.reactedWith(reaction.emoji)}>
                <ul>
                    {[...others, ...(reacted ? [t.reactionYouRow] : [])].map((name, i) => (
                        <li
                            key={i}
                            className={cn(
                                'flex min-h-[48px] items-center px-[2ch]',
                                name !== t.reactionYouRow && 'petal-content',
                            )}
                        >
                            {name}
                        </li>
                    ))}
                </ul>
            </Sheet>
        </>
    );
}
