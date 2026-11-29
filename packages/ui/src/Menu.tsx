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
                sideOffset={6}
                className={cn(
                    'z-50 min-w-48 rounded-xl border border-line bg-surface p-1.5 shadow-lg',
                    'data-[state=open]:animate-[fade-in_120ms_ease-out]',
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
                'flex cursor-default items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm outline-none select-none',
                tone === 'default' && 'text-ink data-[highlighted]:bg-surface-2',
                tone === 'danger' && 'text-danger data-[highlighted]:bg-danger/10',
            )}
        >
            {icon && <span className="flex w-4 justify-center opacity-80">{icon}</span>}
            {children}
        </DropdownMenu.Item>
    );
}

export function MenuSeparator() {
    return <DropdownMenu.Separator className="my-1 h-px bg-line" />;
}
