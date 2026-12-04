import type { ReactNode } from 'react';
import { Dialog as RadixDialog } from 'radix-ui';
import { strings } from '@petal/strings';
import { cn } from './cn';
import { CloseKey } from './Kbd';
import { Sheet } from './Sheet';
import { useReturnFocus } from './returnFocus';
import { usePhone } from './useSheet';

export interface DialogProps {
    open: boolean;
    onOpenChange(open: boolean): void;
    title: ReactNode;
    description?: ReactNode;
    children: ReactNode;
    footer?: ReactNode;
    className?: string;
}

export function Dialog({
    open,
    onOpenChange,
    title,
    description,
    children,
    footer,
    className,
}: DialogProps) {
    const phone = usePhone();
    const onCloseAutoFocus = useReturnFocus(open);
    if (phone)
        return (
            <Sheet open={open} onOpenChange={onOpenChange} title={title}>
                <div className="flex flex-col gap-4 px-[2ch] pb-1">
                    {description && <p className="text-dim">{description}</p>}
                    {children}
                    {footer}
                </div>
            </Sheet>
        );
    return (
        <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
            <RadixDialog.Portal>
                <RadixDialog.Overlay className="fixed inset-0 z-40 bg-bg/70 data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out" />
                <RadixDialog.Content
                    onCloseAutoFocus={onCloseAutoFocus}
                    className={cn(
                        'fixed top-1/2 left-1/2 z-50 flex max-h-[85vh] w-[calc(100vw-2rem)] max-w-[64ch] -translate-x-1/2 -translate-y-1/2 flex-col gap-4',
                        'petal-dialog rounded-box border border-accent bg-bg px-[2ch] pt-5 pb-4 outline-none data-[state=open]:animate-rise data-[state=closed]:animate-sink',
                        className,
                    )}
                >
                    <RadixDialog.Title className="petal-dialog-title absolute -top-[0.8em] left-[1ch] bg-bg px-[0.5ch] font-bold text-accent">
                        {title}
                    </RadixDialog.Title>
                    <RadixDialog.Close
                        aria-label={strings.ui.dialog.close}
                        className="petal-dialog-close absolute -top-[0.8em] right-[1ch] bg-bg px-[0.5ch] text-dim outline-none hover:text-fg focus-visible:text-accent"
                    >
                        <CloseKey>{strings.ui.dialog.esc}</CloseKey>
                    </RadixDialog.Close>
                    {description ? (
                        <RadixDialog.Description className="text-dim">
                            {description}
                        </RadixDialog.Description>
                    ) : (
                        <RadixDialog.Description className="sr-only">
                            {title}
                        </RadixDialog.Description>
                    )}
                    <div className="flex min-h-0 flex-col gap-4 overflow-y-auto">{children}</div>
                    {footer}
                </RadixDialog.Content>
            </RadixDialog.Portal>
        </RadixDialog.Root>
    );
}

export function DialogFooter({ children }: { children: ReactNode }) {
    return <div className="petal-dialog-footer flex justify-end gap-[2ch] pt-1">{children}</div>;
}
