import type { ReactNode } from 'react';
import { Popover as RadixPopover } from 'radix-ui';
import { cn } from './cn';

export const Popover = RadixPopover.Root;
export const PopoverTrigger = RadixPopover.Trigger;
export const PopoverAnchor = RadixPopover.Anchor;

export function PopoverContent({
    children,
    className,
    align = 'start',
    label,
    onCloseAutoFocus,
}: {
    children: ReactNode;
    className?: string;
    align?: 'start' | 'center' | 'end';
    label?: string;
    onCloseAutoFocus?(e: Event): void;
}) {
    return (
        <RadixPopover.Portal>
            <RadixPopover.Content
                align={align}
                sideOffset={4}
                collisionPadding={8}
                aria-label={label}
                onCloseAutoFocus={onCloseAutoFocus}
                className={cn(
                    'petal-menu z-50 rounded-box border border-line bg-bg-2 p-[1.5ch] outline-none data-[state=open]:animate-drop data-[state=closed]:animate-fade-out',
                    className,
                )}
            >
                {children}
            </RadixPopover.Content>
        </RadixPopover.Portal>
    );
}
