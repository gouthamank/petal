import type { ReactNode } from 'react';
import { Tooltip as RadixTooltip } from 'radix-ui';

export function TooltipProvider({ children }: { children: ReactNode }) {
    return <RadixTooltip.Provider delayDuration={200}>{children}</RadixTooltip.Provider>;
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
                    sideOffset={8}
                    className="z-50 rounded-lg bg-ink px-2.5 py-1.5 text-xs font-medium text-bg shadow-md data-[state=delayed-open]:animate-[fade-in_100ms_ease-out]"
                >
                    {content}
                </RadixTooltip.Content>
            </RadixTooltip.Portal>
        </RadixTooltip.Root>
    );
}
