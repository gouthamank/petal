import type { ReactNode } from 'react';
import { DropdownMenu } from 'radix-ui';
import { cn } from './cn';

export const Menu = DropdownMenu.Root;
export const MenuTrigger = DropdownMenu.Trigger;

export function MenuContent({
    children,
    align = 'start',
    className,
}: {
    children: ReactNode;
    align?: 'start' | 'center' | 'end';
    className?: string;
}) {
    return (
        <DropdownMenu.Portal>
            <DropdownMenu.Content
                align={align}
                sideOffset={4}
                className={cn(
                    'petal-menu z-50 min-w-[26ch] rounded-box border border-line bg-bg-2 py-1 data-[state=open]:animate-drop data-[state=closed]:animate-fade-out',
                    className,
                )}
            >
                {children}
            </DropdownMenu.Content>
        </DropdownMenu.Portal>
    );
}

export function MenuItem({
    children,
    onSelect,
    tone = 'default',
    icon,
}: {
    children: ReactNode;
    onSelect(): void;
    tone?: 'default' | 'danger';
    icon?: ReactNode;
}) {
    return (
        <DropdownMenu.Item
            onSelect={onSelect}
            className={cn(
                'petal-menu-item group flex cursor-default items-center gap-[1ch] px-[1ch] outline-none select-none data-[highlighted]:bg-select',
                tone === 'danger' ? 'text-err' : 'text-fg',
            )}
        >
            <span
                aria-hidden
                className="tui-only w-[1ch] text-accent opacity-0 group-data-[highlighted]:opacity-100"
            >
                ›
            </span>
            {icon !== undefined && (
                <span aria-hidden className="w-[2ch] text-center text-dim">
                    {icon}
                </span>
            )}
            {children}
        </DropdownMenu.Item>
    );
}

export function MenuSeparator() {
    return <DropdownMenu.Separator className="my-1 h-px bg-line" />;
}

export function MenuGrid({
    children,
    align = 'end',
    onCloseAutoFocus,
}: {
    children: ReactNode;
    align?: 'start' | 'center' | 'end';
    onCloseAutoFocus?(e: Event): void;
}) {
    return (
        <DropdownMenu.Portal>
            <DropdownMenu.Content
                align={align}
                onCloseAutoFocus={onCloseAutoFocus}
                sideOffset={4}
                className="z-50 grid grid-cols-4 gap-0.5 rounded-box border border-line bg-bg-2 p-1 data-[state=open]:animate-drop data-[state=closed]:animate-fade-out"
            >
                {children}
            </DropdownMenu.Content>
        </DropdownMenu.Portal>
    );
}

export function MenuGridItem({
    children,
    onSelect,
    label,
}: {
    children: ReactNode;
    onSelect(): void;
    label: string;
}) {
    return (
        <DropdownMenu.Item
            onSelect={onSelect}
            aria-label={label}
            className="flex h-[2em] w-[3ch] cursor-default items-center justify-center rounded-[3px] outline-none select-none data-[highlighted]:bg-select"
        >
            {children}
        </DropdownMenu.Item>
    );
}
