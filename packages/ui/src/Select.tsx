import { useEffect, useState, type ReactNode } from 'react';
import { Select as RadixSelect } from 'radix-ui';
import { cn } from './cn';
import { Sheet } from './Sheet';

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
    const current = options.find((o) => o.value === value);
    return (
        <Sheet
            open={open}
            onOpenChange={setOpen}
            title={label}
            trigger={
                <button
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
                </button>
            }
        >
            <div role="listbox" aria-label={label}>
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
                            <span className={cn('min-w-0 truncate', o.content && 'petal-content')}>
                                {o.label}
                            </span>
                        </button>
                    );
                })}
            </div>
        </Sheet>
    );
}
