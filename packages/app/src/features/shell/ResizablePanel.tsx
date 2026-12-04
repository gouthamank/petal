import {
    useLayoutEffect,
    useRef,
    useState,
    type CSSProperties,
    type KeyboardEvent,
    type PointerEvent,
    type ReactNode,
} from 'react';
import { strings } from '@petal/strings';
import { cn, PaneHeader } from '@petal/ui';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { panelWidths, setPanelWidth, type PanelId } from '#app/lib/panels';
import { handBack } from '#app/lib/regions';

const STEP = 16;
// Leave the main column at least this share of the window.
const MAX_SHARE = 0.55;

export interface ResizablePanelProps {
    id: PanelId;
    side: 'left' | 'right';
    defaultWidth: string;
    min: number;
    max: number;
    as?: 'aside' | 'nav' | 'div';
    label: string;
    className?: string;
    bodyClassName?: string;
    // Phones show the panel full screen, so it needs its own way out when it has no header.
    onClose?(): void;
    // Phones: the header's title (defaults to the label) and a line of context under it.
    title?: ReactNode;
    subtitle?: ReactNode;
    // Desktop: the row above the body; phones build theirs from title and subtitle.
    header?: ReactNode;
    headerClassName?: string;
    children: ReactNode;
}

export function ResizablePanel({
    id,
    side,
    defaultWidth,
    min,
    max,
    as: Tag = 'aside',
    label,
    className,
    bodyClassName,
    onClose,
    title,
    subtitle,
    header,
    headerClassName,
    children,
}: ResizablePanelProps) {
    const phone = useMediaQuery(PHONE);
    const stored = panelWidths.use()[id];
    const panel = useRef<HTMLElement>(null);
    const [width, setWidth] = useState<number>();
    // Unmounting without a slide (the docked inspector) hands focus back the same way.
    useLayoutEffect(() => {
        if (side === 'left') return;
        const opener = document.activeElement as HTMLElement | null;
        const el = panel.current;
        return () => handBack(el, opener);
    }, [side]);

    useLayoutEffect(() => {
        const el = panel.current;
        if (!el || typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(([entry]) =>
            setWidth(Math.round(entry!.contentRect.width)),
        );
        observer.observe(el);
        return () => observer.disconnect();
    }, []);
    const clamp = (w: number) =>
        Math.round(Math.min(Math.max(w, min), Math.min(max, window.innerWidth * MAX_SHARE)));
    const current = () => panel.current?.getBoundingClientRect().width ?? min;

    const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
        if (e.button !== 0) return;
        e.preventDefault();
        const startX = e.clientX;
        const startWidth = current();
        document.body.style.userSelect = 'none';
        document.body.style.cursor = 'col-resize';
        const move = (ev: globalThis.PointerEvent) => {
            const dx = ev.clientX - startX;
            setPanelWidth(id, clamp(side === 'left' ? startWidth + dx : startWidth - dx));
        };
        const up = () => {
            document.body.style.userSelect = '';
            document.body.style.cursor = '';
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
            window.removeEventListener('pointercancel', up);
        };
        // On the window, not the handle: the edge moves away from the pointer while dragging.
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
        window.addEventListener('pointercancel', up);
    };

    const onKeyDown = (e: KeyboardEvent) => {
        const grow = side === 'left' ? 'ArrowRight' : 'ArrowLeft';
        const shrink = side === 'left' ? 'ArrowLeft' : 'ArrowRight';
        if (e.key !== grow && e.key !== shrink && e.key !== 'Home' && e.key !== 'End') return;
        e.preventDefault();
        if (e.key === 'Home') return setPanelWidth(id, min);
        if (e.key === 'End') return setPanelWidth(id, clamp(max));
        setPanelWidth(id, clamp(current() + (e.key === grow ? STEP : -STEP)));
    };

    const style: CSSProperties = { width: stored ? clamp(stored) : defaultWidth };

    if (phone) {
        return (
            <Tag
                aria-label={label}
                className={cn(
                    'fixed inset-0 z-30 flex animate-view-in flex-col bg-bg pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]',
                    className,
                    'border-0',
                )}
            >
                {onClose && (
                    <PaneHeader>
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label={strings.shell.panel.close(label)}
                            className="-ml-[1.5ch] grid h-[44px] w-[44px] shrink-0 place-items-center rounded-box text-lg text-accent outline-none hover:bg-bg-2 focus-visible:bg-select"
                        >
                            <span aria-hidden>‹</span>
                        </button>
                        <span className="min-w-0 flex-1 leading-tight">
                            <span className="block truncate font-bold">{title ?? label}</span>
                            {subtitle && (
                                <span className="block truncate text-[0.85em] text-dim">
                                    {subtitle}
                                </span>
                            )}
                        </span>
                    </PaneHeader>
                )}
                <div className={cn('min-h-0 flex-1', bodyClassName)}>{children}</div>
            </Tag>
        );
    }

    return (
        <Tag
            ref={panel as never}
            aria-label={label}
            style={style}
            data-region={side === 'left' ? 'nav' : 'side'}
            className={cn('relative flex shrink-0 flex-col', className)}
        >
            {header && <PaneHeader className={headerClassName}>{header}</PaneHeader>}
            <div className={cn('min-h-0 flex-1', bodyClassName)}>{children}</div>
            <div
                role="separator"
                aria-orientation="vertical"
                aria-label={strings.shell.panel.resize(label)}
                aria-valuemin={min}
                aria-valuemax={max}
                aria-valuenow={stored ?? width ?? min}
                tabIndex={0}
                onPointerDown={onPointerDown}
                onKeyDown={onKeyDown}
                onDoubleClick={() => setPanelWidth(id, undefined)}
                className={cn(
                    'group/handle absolute inset-y-0 z-10 w-[7px] cursor-col-resize outline-none',
                    side === 'left' ? 'right-0' : 'left-0',
                )}
            >
                <span
                    className={cn(
                        'absolute inset-y-0 w-px bg-transparent transition-colors group-hover/handle:bg-accent group-focus-visible/handle:bg-accent group-active/handle:bg-accent',
                        side === 'left' ? '-right-px' : '-left-px',
                    )}
                />
            </div>
        </Tag>
    );
}
