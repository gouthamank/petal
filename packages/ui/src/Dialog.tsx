import type { ReactNode } from 'react';
import { Dialog as RadixDialog } from 'radix-ui';
import { X } from 'lucide-react';
import { cn } from './cn';

export interface DialogProps {
    open: boolean;
    onOpenChange(open: boolean): void;
    title: string;
    description?: ReactNode;
    children: ReactNode;
    className?: string;
}

export function Dialog({
    open,
    onOpenChange,
    title,
    description,
    children,
    className,
}: DialogProps) {
    return (
        <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
            <RadixDialog.Portal>
                <RadixDialog.Overlay className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[2px] data-[state=open]:animate-[fade-in_150ms_ease-out]" />
                <RadixDialog.Content
                    className={cn(
                        'fixed top-1/2 left-1/2 z-50 flex max-h-[85vh] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col gap-5 overflow-y-auto',
                        'rounded-petal border border-line bg-surface p-6 shadow-xl outline-none',
                        'data-[state=open]:animate-[dialog-in_180ms_ease-out]',
                        className,
                    )}
                >
                    <div className="flex items-start justify-between gap-4">
                        <div className="flex flex-col gap-1">
                            <RadixDialog.Title className="text-lg font-semibold tracking-tight">
                                {title}
                            </RadixDialog.Title>
                            {description ? (
                                <RadixDialog.Description className="text-sm text-muted">
                                    {description}
                                </RadixDialog.Description>
                            ) : (
                                <RadixDialog.Description className="sr-only">
                                    {title}
                                </RadixDialog.Description>
                            )}
                        </div>
                        <RadixDialog.Close
                            className="-mt-1 -mr-2 rounded-full p-1.5 text-muted outline-none hover:bg-surface-2 hover:text-ink focus-visible:ring-2 focus-visible:ring-accent"
                            aria-label="Close"
                        >
                            <X size={18} />
                        </RadixDialog.Close>
                    </div>
                    {children}
                </RadixDialog.Content>
            </RadixDialog.Portal>
        </RadixDialog.Root>
    );
}

export function DialogFooter({ children }: { children: ReactNode }) {
    return <div className="flex justify-end gap-2 pt-1">{children}</div>;
}
