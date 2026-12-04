import { type PointerEventHandler, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { type Channel } from '@petal/protocol';
import { cn, RowMore } from '@petal/ui';
import { strings } from '@petal/strings';
import { useLongPress } from '#app/lib/longPress';
import { activeRowClass, rowClass } from './NavPane';

const s = strings.nav;

export function ChannelRow({
    channel,
    unread,
    mentions,
    sortable,
    handle,
    editable,
    onEdit,
    onOpen,
    onLongPress,
    children,
}: {
    channel: Channel;
    unread: boolean;
    mentions: number;
    sortable: boolean;
    handle: boolean;
    editable: boolean;
    onEdit(): void;
    onOpen?(): void;
    onLongPress?(): void;
    children?: ReactNode;
}) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
        id: channel.id,
        disabled: !sortable,
    });
    const press = useLongPress(onLongPress);
    const drag = sortable ? { ...attributes, ...listeners } : {};
    // Pointer drags start anywhere on the row; keyboard drags (Space) start from the focused link.
    const pointerDrag =
        sortable && !handle
            ? { onPointerDown: listeners?.onPointerDown as PointerEventHandler | undefined }
            : {};
    const keyDrag =
        sortable && !handle
            ? {
                  'aria-describedby': attributes['aria-describedby'],
                  'aria-pressed': attributes['aria-pressed'],
              }
            : {};
    return (
        <div
            ref={setNodeRef}
            style={{ transform: CSS.Translate.toString(transform), transition }}
            className={cn('relative', isDragging && 'z-10')}
            {...pointerDrag}
        >
            <Link
                {...press}
                {...keyDrag}
                data-row=""
                inert={handle}
                onKeyDown={(e) => {
                    if (editable && (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10'))) {
                        e.preventDefault();
                        return onEdit();
                    }
                    if (sortable && !handle) listeners?.onKeyDown?.(e);
                }}
                to="/servers/$serverId/$channelId"
                params={{ serverId: channel.serverId, channelId: channel.id }}
                className={cn(
                    rowClass,
                    onLongPress && 'select-none [-webkit-touch-callout:none]',
                    isDragging && 'bg-select text-fg outline outline-1 outline-accent',
                )}
                activeProps={{ className: activeRowClass }}
                onClick={(e) => {
                    // The capture listener cancels the click that ends a drag; modified clicks open elsewhere.
                    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
                    onOpen?.();
                }}
            >
                <span aria-hidden className="w-[1ch] text-accent">
                    {channel.type === 'text' ? '#' : '♪'}
                </span>
                <span
                    className={cn('petal-content flex-1 truncate', unread && 'font-bold text-fg')}
                >
                    {channel.name}
                </span>
                {mentions > 0 ? (
                    <span
                        className="rounded-[3px] bg-accent px-[0.5ch] text-accent-ink"
                        aria-label={s.activity.mentions(mentions)}
                    >
                        @{mentions}
                    </span>
                ) : (
                    unread && (
                        <span className="text-accent" aria-label={s.activity.unread}>
                            •
                        </span>
                    )
                )}
                {editable && (
                    <span
                        role="button"
                        tabIndex={-1}
                        aria-label={s.channel.edit(channel.name)}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            onEdit();
                        }}
                        className="px-[0.5ch] text-dim petal-reveal opacity-0 group-hover:opacity-100 hover:text-fg focus:opacity-100"
                    >
                        ⚙
                    </span>
                )}
                {onLongPress && !handle && (
                    <RowMore label={s.channel.actionsFor(channel.name)} onOpen={onLongPress} />
                )}
            </Link>
            {handle && (
                <button
                    type="button"
                    {...drag}
                    aria-label={s.reorder.handle(channel.name)}
                    className="absolute inset-y-0 right-0 grid w-[48px] touch-none place-items-center text-dim outline-none focus-visible:text-accent"
                >
                    <span aria-hidden>≡</span>
                </button>
            )}
            {children}
        </div>
    );
}
