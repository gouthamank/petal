import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { Dialog, Select as RadixSelect } from 'radix-ui';
import { cn } from './cn';

export interface SelectOption<T extends string> {
    value: T;
    label: ReactNode;
    // User content (device or role names) keeps its own casing under the tui style.
    content?: boolean;
}

export interface SelectProps<T extends string> {
    value: T | null;
    onValueChange(value: T): void;
    options: SelectOption<NoInfer<T>>[];
    label: string;
    placeholder?: ReactNode;
    disabled?: boolean;
    className?: string;
    id?: string;
    'aria-invalid'?: boolean;
    'aria-describedby'?: string;
}

// Radix reserves the empty string for "nothing selected", but options like "System default" use it.
const EMPTY = '\u0000';
const toRadix = (v: string) => (v === '' ? EMPTY : v);
const fromRadix = (v: string) => (v === EMPTY ? '' : v);

const SHEET_QUERY = '(pointer: coarse), (max-width: 640px)';
const DISMISS_PX = 80;

function useSheet() {
    const query = () =>
        typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(SHEET_QUERY);
    const [sheet, setSheet] = useState(() => {
        const q = query();
        return q ? q.matches : false;
    });
    useEffect(() => {
        const q = query();
        if (!q) return;
        const sync = () => setSheet(q.matches);
        q.addEventListener('change', sync);
        return () => q.removeEventListener('change', sync);
    }, []);
    return sheet;
}

const triggerClass =
    'petal-input petal-select flex h-[2.3em] w-full items-center gap-[1ch] rounded-box border border-line bg-bg px-[1ch] text-left text-fg outline-none focus:border-accent disabled:opacity-50 data-[state=open]:border-accent';

function TriggerBody({ text, content }: { text: ReactNode; content?: boolean }) {
    return (
        <>
            <span className={cn('min-w-0 flex-1 truncate', content && 'petal-content')}>
                {text}
            </span>
            <span aria-hidden className="petal-select-arrow text-dim">
                ▾
            </span>
        </>
    );
}

export function Select<T extends string>(props: SelectProps<T>) {
    return useSheet() ? <SheetSelect {...props} /> : <PopoverSelect {...props} />;
}

function PopoverSelect<T extends string>({
    value,
    onValueChange,
    options,
    label,
    placeholder,
    disabled,
    className,
    ...aria
}: SelectProps<T>) {
    const current = options.find((o) => o.value === value);
    return (
        <RadixSelect.Root
            value={value === null ? '' : toRadix(value)}
            onValueChange={(v) => onValueChange(fromRadix(v) as T)}
            disabled={disabled}
        >
            <RadixSelect.Trigger
                aria-label={label}
                className={cn(triggerClass, className)}
                {...aria}
            >
                <RadixSelect.Value placeholder={placeholder} asChild>
                    <span className="contents">
                        <TriggerBody
                            text={current?.label ?? placeholder}
                            content={current?.content}
                        />
                    </span>
                </RadixSelect.Value>
            </RadixSelect.Trigger>
            <RadixSelect.Portal>
                <RadixSelect.Content
                    position="popper"
                    sideOffset={4}
                    className="petal-menu z-[60] max-h-[min(24em,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-box border border-line bg-bg-2 py-1 data-[state=open]:animate-drop"
                >
                    <RadixSelect.Viewport>
                        {options.map((o) => (
                            <RadixSelect.Item
                                key={o.value}
                                value={toRadix(o.value)}
                                className="petal-menu-item group flex cursor-default items-center gap-[1ch] px-[1ch] text-fg outline-none select-none data-[highlighted]:bg-select"
                            >
                                <span
                                    aria-hidden
                                    className="tui-only w-[1ch] text-accent opacity-0 group-data-[highlighted]:opacity-100"
                                >
                                    ›
                                </span>
                                <span aria-hidden className="w-[2ch] text-center text-accent">
                                    <RadixSelect.ItemIndicator>●</RadixSelect.ItemIndicator>
                                </span>
                                <RadixSelect.ItemText>
                                    <span className={cn(o.content && 'petal-content')}>
                                        {o.label}
                                    </span>
                                </RadixSelect.ItemText>
                            </RadixSelect.Item>
                        ))}
                    </RadixSelect.Viewport>
                </RadixSelect.Content>
            </RadixSelect.Portal>
        </RadixSelect.Root>
    );
}

function SheetSelect<T extends string>({
    value,
    onValueChange,
    options,
    label,
    placeholder,
    disabled,
    className,
    ...aria
}: SelectProps<T>) {
    const [open, setOpen] = useState(false);
    const [drag, setDrag] = useState(0);
    const [dragging, setDragging] = useState(false);
    // A drag that dismisses slides the sheet off from where it was let go instead of replaying the close animation.
    const [leaving, setLeaving] = useState(false);
    const start = useRef<number | null>(null);
    const current = options.find((o) => o.value === value);

    const down = (e: PointerEvent<HTMLDivElement>) => {
        start.current = e.clientY;
        setDragging(true);
        e.currentTarget.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent<HTMLDivElement>) => {
        if (start.current !== null) setDrag(Math.max(0, e.clientY - start.current));
    };
    const up = () => {
        start.current = null;
        setDragging(false);
        if (drag > DISMISS_PX) setLeaving(true);
        else setDrag(0);
    };
    const openChange = (next: boolean) => {
        setOpen(next);
        if (next) {
            setLeaving(false);
            setDrag(0);
        }
    };

    return (
        <Dialog.Root open={open} onOpenChange={openChange}>
            <Dialog.Trigger
                type="button"
                role="combobox"
                aria-expanded={open}
                aria-label={label}
                disabled={disabled}
                data-state={open ? 'open' : 'closed'}
                className={cn(triggerClass, className)}
                {...aria}
            >
                <TriggerBody text={current?.label ?? placeholder} content={current?.content} />
            </Dialog.Trigger>
            <Dialog.Portal>
                <Dialog.Overlay className="fixed inset-0 z-[60] bg-bg/70 data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out" />
                <Dialog.Content
                    aria-describedby={undefined}
                    style={{
                        transform: leaving
                            ? 'translateY(100%)'
                            : drag
                              ? `translateY(${drag}px)`
                              : undefined,
                        transition: dragging ? 'none' : 'transform 160ms ease-out',
                    }}
                    onTransitionEnd={(e) => {
                        if (leaving && e.propertyName === 'transform') setOpen(false);
                    }}
                    className={cn(
                        'petal-sheet fixed inset-x-0 bottom-0 z-[60] flex max-h-[70vh] flex-col rounded-t-box border-t border-accent bg-bg pb-[max(0.75rem,env(safe-area-inset-bottom))] outline-none data-[state=open]:animate-sheet-up',
                        leaving
                            ? 'data-[state=closed]:animate-none'
                            : 'data-[state=closed]:animate-sheet-down',
                    )}
                >
                    <div
                        onPointerDown={down}
                        onPointerMove={move}
                        onPointerUp={up}
                        onPointerCancel={up}
                        className="flex touch-none flex-col items-center gap-2 px-[2ch] pt-2 pb-3"
                    >
                        <span aria-hidden className="h-1 w-10 rounded-full bg-line" />
                        <Dialog.Title className="self-start font-bold text-accent">
                            {label}
                        </Dialog.Title>
                    </div>
                    <div role="listbox" aria-label={label} className="overflow-y-auto">
                        {options.map((o) => {
                            const on = o.value === value;
                            return (
                                <button
                                    key={o.value}
                                    type="button"
                                    role="option"
                                    aria-selected={on}
                                    onClick={() => {
                                        onValueChange(o.value);
                                        setOpen(false);
                                    }}
                                    className={cn(
                                        'flex min-h-12 w-full items-center gap-[1ch] px-[2ch] text-left outline-none active:bg-select focus-visible:bg-select',
                                        on ? 'text-fg' : 'text-dim',
                                    )}
                                >
                                    <span aria-hidden className="w-[2ch] text-center text-accent">
                                        {on ? '●' : ''}
                                    </span>
                                    <span
                                        className={cn(
                                            'min-w-0 truncate',
                                            o.content && 'petal-content',
                                        )}
                                    >
                                        {o.label}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </Dialog.Content>
            </Dialog.Portal>
        </Dialog.Root>
    );
}
