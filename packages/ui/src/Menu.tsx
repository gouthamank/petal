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
                    'z-50 min-w-[26ch] rounded-box border border-line bg-bg-2 py-1 data-[state=open]:animate-drop data-[state=closed]:animate-fade-out',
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
                'group flex cursor-default items-center gap-[1ch] px-[1ch] outline-none select-none data-[highlighted]:bg-select',
                tone === 'danger' ? 'text-err' : 'text-fg',
            )}
        >
            <span className="w-[1ch] text-accent opacity-0 group-data-[highlighted]:opacity-100">
                ›
            </span>
            {icon !== undefined && <span className="w-[2ch] text-center text-dim">{icon}</span>}
            {children}
        </DropdownMenu.Item>
    );
}

export function MenuSeparator() {
    return <DropdownMenu.Separator className="my-1 h-px bg-line" />;
}
