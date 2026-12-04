import type { ReactNode } from 'react';
import { cn, Screen } from '@petal/ui';

export function PhoneScreen({
    open,
    onClose,
    title,
    children,
    footer,
}: {
    open: boolean;
    onClose(): void;
    title: string;
    children: ReactNode;
    footer?: ReactNode;
}) {
    return (
        <Screen
            open={open}
            onOpenChange={(next) => !next && onClose()}
            title={title}
            className="flex-col"
        >
            {children}
            <div className="shrink-0 [&_.petal-btn]:min-h-[44px] [&>.petal-unsaved]:mx-[2ch] [&>.petal-unsaved]:my-2">
                {footer}
            </div>
        </Screen>
    );
}

export function PageHeader({
    title,
    subtitle,
    onBack,
    backLabel,
}: {
    title: ReactNode;
    subtitle?: ReactNode;
    onBack(): void;
    backLabel: string;
}) {
    return (
        <div className="flex min-h-[52px] shrink-0 items-center gap-[1ch] border-b border-line px-[2ch]">
            <button
                type="button"
                onClick={onBack}
                aria-label={backLabel}
                className="-ml-[1.5ch] grid h-[44px] w-[44px] shrink-0 place-items-center rounded-box text-lg text-accent outline-none hover:bg-bg-2 focus-visible:bg-select"
            >
                <span aria-hidden>‹</span>
            </button>
            <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate font-bold">{title}</span>
                {subtitle && (
                    <span className="block truncate text-[0.85em] text-dim">{subtitle}</span>
                )}
            </span>
        </div>
    );
}

export function PageBody({ children }: { children: ReactNode }) {
    return (
        <div className="flex min-h-0 flex-1 animate-view-in flex-col gap-4 overflow-y-auto px-[2ch] py-4 [&_.petal-btn]:min-h-[48px] [&_.petal-btn]:w-full">
            {children}
        </div>
    );
}

export function GroupLabel({ children }: { children: ReactNode }) {
    return <h2 className="-mb-2 text-[0.9em] text-dim">{children}</h2>;
}

export function Group({ children, label }: { children: ReactNode; label?: string }) {
    return (
        <div
            role={label ? 'group' : undefined}
            aria-label={label}
            className="flex flex-col divide-y divide-line overflow-hidden rounded-box border border-line"
        >
            {children}
        </div>
    );
}

export function GroupRow({
    glyph,
    label,
    sub,
    onClick,
    danger = false,
    chevron = false,
    accent = false,
}: {
    glyph?: ReactNode;
    label: ReactNode;
    sub?: ReactNode;
    onClick(): void;
    danger?: boolean;
    chevron?: boolean;
    accent?: boolean;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={cn(
                'flex min-h-[48px] w-full items-center gap-[1.5ch] px-[1.5ch] py-1.5 text-left outline-none hover:bg-bg-2 focus-visible:bg-select active:bg-select',
                danger ? 'text-err' : accent ? 'text-accent' : 'text-fg',
            )}
        >
            {glyph !== undefined && (
                <span
                    aria-hidden
                    className={cn('w-[2ch] shrink-0 text-center', !danger && 'text-accent')}
                >
                    {glyph}
                </span>
            )}
            <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate">{label}</span>
                {sub && <span className="block truncate text-[0.85em] text-dim">{sub}</span>}
            </span>
            {chevron && (
                <span aria-hidden className="text-dim">
                    ›
                </span>
            )}
        </button>
    );
}

export function Segments<T extends string>({
    value,
    onChange,
    options,
    label,
}: {
    value: T;
    onChange(value: T): void;
    options: Array<{ value: T; label: string }>;
    label: string;
}) {
    return (
        <div
            role="tablist"
            aria-label={label}
            className="flex h-[40px] shrink-0 overflow-hidden rounded-box border border-line"
        >
            {options.map((o) => (
                <button
                    key={o.value}
                    type="button"
                    role="tab"
                    aria-selected={o.value === value}
                    onClick={() => onChange(o.value)}
                    className={cn(
                        'flex flex-1 items-center justify-center outline-none focus-visible:text-accent',
                        o.value === value
                            ? 'bg-select font-bold text-fg'
                            : 'text-dim hover:bg-bg-2 hover:text-fg',
                    )}
                >
                    {o.label}
                </button>
            ))}
        </div>
    );
}
