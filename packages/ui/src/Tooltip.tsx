import type { ReactNode } from 'react';
import { Tooltip as RadixTooltip } from 'radix-ui';

export function TooltipProvider({ children }: { children: ReactNode }) {
    // Tooltips hold no controls; a hoverable tooltip lingers while the pointer crosses neighbouring buttons.
    return (
        <RadixTooltip.Provider delayDuration={300} disableHoverableContent>
            {children}
        </RadixTooltip.Provider>
    );
}

export function Tooltip({
    content,
    side = 'top',
    children,
}: {
    content: ReactNode;
    side?: 'top' | 'right' | 'bottom' | 'left';
    children: ReactNode;
}) {
    return (
        <RadixTooltip.Root>
            <RadixTooltip.Trigger asChild>{children}</RadixTooltip.Trigger>
            <RadixTooltip.Portal>
                <RadixTooltip.Content
                    side={side}
                    sideOffset={6}
                    className="z-50 rounded-[4px] border border-line bg-bg-2 px-[1ch] text-fg data-[state=delayed-open]:animate-fade-in"
                >
                    {content}
                </RadixTooltip.Content>
            </RadixTooltip.Portal>
        </RadixTooltip.Root>
    );
}
