import { useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { Dialog } from 'radix-ui';
import { cn } from './cn';
import { useKeyboardInset } from './useSheet';

const DISMISS_PX = 80;

export interface SheetProps {
    open: boolean;
    onOpenChange(open: boolean): void;
    title: ReactNode;
    // Rendered as the dialog trigger, so focus returns to it on close.
    trigger?: ReactNode;
    children: ReactNode;
}

export function Sheet({ open, onOpenChange, title, trigger, children }: SheetProps) {
    const [drag, setDrag] = useState(0);
    const [dragging, setDragging] = useState(false);
    // A drag that dismisses slides the sheet off from where it was let go instead of replaying the close animation.
    const [leaving, setLeaving] = useState(false);
    const start = useRef<number | null>(null);
    const inset = useKeyboardInset(open);

    const down = (e: PointerEvent<HTMLDivElement>) => {
        start.current = e.clientY;
        setDragging(true);
        e.currentTarget.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent<HTMLDivElement>) => {
        if (start.current !== null) setDrag(Math.max(0, e.clientY - start.current));
    };
    const up = () => {
        start.current = null;
        setDragging(false);
        if (drag > DISMISS_PX) setLeaving(true);
        else setDrag(0);
    };
    const openChange = (next: boolean) => {
        if (next) {
            setLeaving(false);
            setDrag(0);
        }
        onOpenChange(next);
    };

    return (
        <Dialog.Root open={open} onOpenChange={openChange}>
            {trigger && <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>}
            <Dialog.Portal>
                <Dialog.Overlay className="fixed inset-0 z-[60] bg-bg/70 data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out" />
                <Dialog.Content
                    aria-describedby={undefined}
                    style={{
                        bottom: inset || undefined,
                        maxHeight: inset ? `calc(100dvh - ${inset}px - 2rem)` : undefined,
                        transform: leaving
                            ? 'translateY(100%)'
                            : drag
                              ? `translateY(${drag}px)`
                              : undefined,
                        transition: dragging ? 'none' : 'transform 160ms ease-out',
                    }}
                    onTransitionEnd={(e) => {
                        if (leaving && e.propertyName === 'transform') onOpenChange(false);
                    }}
                    className={cn(
                        'petal-sheet fixed inset-x-0 bottom-0 z-[60] flex max-h-[85dvh] flex-col rounded-t-box border-t border-accent bg-bg pb-[max(0.75rem,env(safe-area-inset-bottom))] outline-none data-[state=open]:animate-sheet-up',
                        leaving
                            ? 'data-[state=closed]:animate-none'
                            : 'data-[state=closed]:animate-sheet-down',
                    )}
                >
                    <div
                        onPointerDown={down}
                        onPointerMove={move}
                        onPointerUp={up}
                        onPointerCancel={up}
                        className="flex touch-none flex-col items-center gap-2 px-[2ch] pt-2 pb-3"
                    >
                        <span aria-hidden className="h-1 w-10 rounded-full bg-line" />
                        <Dialog.Title className="w-full min-w-0 font-bold text-accent">
                            {title}
                        </Dialog.Title>
                    </div>
                    <div className="overflow-y-auto">{children}</div>
                </Dialog.Content>
            </Dialog.Portal>
        </Dialog.Root>
    );
}
