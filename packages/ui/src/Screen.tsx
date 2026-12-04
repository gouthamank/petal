import { useRef, type ReactNode } from 'react';
import { Dialog as RadixDialog } from 'radix-ui';
import { cn } from './cn';
import { useReturnFocus } from './returnFocus';

export function Screen({
    open,
    onOpenChange,
    title,
    children,
    className,
    initialFocus,
}: {
    open: boolean;
    onOpenChange(open: boolean): void;
    title: string;
    children: ReactNode;
    className?: string;
    initialFocus?(): HTMLElement | null;
}) {
    const onCloseAutoFocus = useReturnFocus(open);
    const content = useRef<HTMLDivElement>(null);
    return (
        <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
            <RadixDialog.Portal>
                {/* Both start below the desktop title bar so the window stays draggable. */}
                <RadixDialog.Overlay className="fixed inset-x-0 top-[env(titlebar-area-height,0px)] bottom-0 z-40 bg-bg/70 data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out" />
                <RadixDialog.Content
                    ref={content}
                    aria-describedby={undefined}
                    // A sheet or dialog opened over the screen joins Radix's layer stack an effect after it
                    // appears; Esc in that gap would close the screen under it, so Esc waits for it.
                    onEscapeKeyDown={(e) => {
                        const mine = content.current;
                        const above = [
                            ...document.querySelectorAll('[role="dialog"][data-state="open"]'),
                        ].some((d) => d !== mine && !mine?.contains(d));
                        if (above) e.preventDefault();
                    }}
                    data-title={title}
                    onCloseAutoFocus={onCloseAutoFocus}
                    onOpenAutoFocus={(e) => {
                        const target = initialFocus?.();
                        if (target) {
                            e.preventDefault();
                            target.focus();
                        }
                    }}
                    className={cn(
                        'petal-screen fixed inset-x-[clamp(1rem,4vw,3rem)] top-[calc(env(titlebar-area-height,0px)+clamp(1rem,4vh,2.5rem))] bottom-[clamp(1rem,4vh,2.5rem)] z-50 flex overflow-hidden rounded-box border border-line bg-bg outline-none shadow-[0_12px_40px_rgb(0_0_0/0.4)]',
                        'data-[state=open]:animate-rise data-[state=closed]:animate-sink',
                        'max-[640px]:inset-0 max-[640px]:top-[env(titlebar-area-height,0px)] max-[640px]:rounded-none max-[640px]:border-0',
                        'max-[640px]:pt-[env(safe-area-inset-top)] max-[640px]:pr-[env(safe-area-inset-right)] max-[640px]:pb-[env(safe-area-inset-bottom)] max-[640px]:pl-[env(safe-area-inset-left)]',
                        className,
                    )}
                >
                    <RadixDialog.Title className="sr-only">{title}</RadixDialog.Title>
                    {children}
                </RadixDialog.Content>
            </RadixDialog.Portal>
        </RadixDialog.Root>
    );
}
