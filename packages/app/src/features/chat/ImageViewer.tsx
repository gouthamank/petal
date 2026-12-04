import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { strings } from '@petal/strings';
import { Button, Dialog, Icon, Screen } from '@petal/ui';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { timelineQuery, type Scope } from '#app/lib/messages';
import { Content } from '#app/lib/rich';
import { useServices } from '#app/lib/services';
import { viewer, viewerScope } from '#app/lib/viewer';
import { fileSize, time } from './format';

const s = strings.chat.viewer;
const SWIPE_PX = 60;

export function ImageViewer({
    scope,
    displayName,
}: {
    scope: Scope;
    displayName(userId: string | null, fallback: string): string;
}) {
    const { api, platform } = useServices();
    const open = viewer.use();
    const { data } = useQuery(timelineQuery(api, scope));
    const key = viewerScope({ channelId: scope.channelId, threadId: scope.threadId ?? null });
    const images = useMemo(
        () =>
            (data?.messages ?? []).flatMap((m) =>
                m.deletedAt
                    ? []
                    : m.attachments
                          .filter((a) => a.mime.startsWith('image/'))
                          .map((a) => ({ ...a, message: m })),
            ),
        [data?.messages],
    );
    const index = open?.scope === key ? images.findIndex((i) => i.id === open.attachmentId) : -1;
    const image = index >= 0 ? images[index] : undefined;
    // The dialog animates out after closing; keep painting the last image until it unmounts.
    const last = useRef(image);
    if (image) last.current = image;
    const shown = image ?? last.current;
    const shownIndex = shown ? images.findIndex((i) => i.id === shown.id) : -1;
    const url = shown ? (api.assetUrl(shown.url) ?? shown.url) : '';

    const go = (delta: number) => {
        if (!images.length || index < 0) return;
        const next = images[(index + delta + images.length) % images.length]!;
        viewer.set({ scope: key, attachmentId: next.id });
    };
    const openExternal = () => {
        if (platform.kind === 'desktop') platform.openExternal(url);
        else window.open(url, '_blank', 'noopener,noreferrer');
    };
    const download = () => {
        const a = document.createElement('a');
        a.href = `${url}?download=1`;
        a.download = image?.name ?? '';
        a.click();
    };

    const phone = useMediaQuery(PHONE);
    const [dx, setDx] = useState(0);
    const startX = useRef<number | null>(null);
    const canShare = typeof navigator.share === 'function';
    const share = async () => {
        try {
            await navigator.share({ title: shown?.name, url });
        } catch {
            // Closing the share sheet rejects; nothing to report.
        }
    };
    const down = (e: PointerEvent<HTMLDivElement>) => {
        startX.current = e.clientX;
        e.currentTarget.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
        if (startX.current !== null) setDx(e.clientX - startX.current);
    };
    const up = () => {
        startX.current = null;
        if (Math.abs(dx) > SWIPE_PX && images.length > 1) go(dx < 0 ? 1 : -1);
        setDx(0);
    };

    useEffect(() => {
        if (!image) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.metaKey || e.ctrlKey || e.altKey) return;
            if (e.key === 'ArrowRight') go(1);
            else if (e.key === 'ArrowLeft') go(-1);
            else if (e.key === 'o') openExternal();
            else if (e.key === 'd') download();
            else return;
            e.preventDefault();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    });

    if (phone)
        return (
            <Screen
                open={!!image}
                onOpenChange={(o) => !o && viewer.set(null)}
                title={shown?.name ?? s.image}
                className="flex-col !bg-black text-[#eee]"
            >
                {shown && (
                    <>
                        <div className="flex min-h-[52px] shrink-0 items-center gap-[1ch] px-[2ch]">
                            <button
                                type="button"
                                onClick={() => viewer.set(null)}
                                aria-label={strings.common.close}
                                className="-ml-[1.5ch] grid h-[44px] w-[44px] place-items-center text-lg text-white outline-none focus-visible:ring-2 focus-visible:ring-white"
                            >
                                <span aria-hidden>‹</span>
                            </button>
                            <span className="min-w-0 flex-1 leading-tight">
                                <span className="petal-content block truncate">{shown.name}</span>
                                <span className="block truncate text-[0.85em] text-[#999]">
                                    <Content>
                                        {displayName(
                                            shown.message.authorId,
                                            shown.message.authorName,
                                        )}
                                    </Content>{' '}
                                    · {time(shown.message.createdAt)}
                                    {images.length > 1 &&
                                        ` · ${s.position(shownIndex + 1, images.length)}`}
                                </span>
                            </span>
                        </div>
                        <div
                            onPointerDown={down}
                            onPointerMove={move}
                            onPointerUp={up}
                            onPointerCancel={up}
                            className="flex min-h-0 flex-1 touch-pan-y items-center justify-center overflow-hidden"
                        >
                            <img
                                key={shown.id}
                                src={url}
                                alt={shown.name}
                                draggable={false}
                                style={{
                                    transform: dx ? `translateX(${dx}px)` : undefined,
                                    transition:
                                        startX.current === null
                                            ? 'transform 160ms ease-out'
                                            : 'none',
                                }}
                                className="petal-content max-h-full max-w-full animate-fade-in object-contain select-none"
                            />
                        </div>
                        <div className="flex shrink-0 justify-around px-[2ch] pt-3 pb-4">
                            {canShare && (
                                <ViewerAction
                                    icon="share"
                                    label={s.share}
                                    onClick={() => void share()}
                                />
                            )}
                            <ViewerAction icon="download" label={s.save} onClick={download} />
                            <ViewerAction icon="external" label={s.open} onClick={openExternal} />
                        </div>
                    </>
                )}
            </Screen>
        );

    return (
        <Dialog
            open={!!image}
            onOpenChange={(o) => !o && viewer.set(null)}
            title={shown ? <Content>{shown.name}</Content> : s.image}
            className="max-w-[min(92vw,1200px)]"
        >
            {shown && (
                <>
                    <div className="flex min-h-0 items-center justify-center">
                        <img
                            key={shown.id}
                            src={url}
                            alt={shown.name}
                            className="petal-content max-h-[70vh] max-w-full animate-fade-in rounded-[4px] border border-line object-contain"
                        />
                    </div>
                    <div className="flex flex-wrap items-center gap-x-[2ch] gap-y-1">
                        <span className="text-dim">
                            {shownIndex + 1} / {images.length} · {fileSize(shown.size)} ·{' '}
                            <Content>
                                {displayName(shown.message.authorId, shown.message.authorName)}
                            </Content>{' '}
                            · {time(shown.message.createdAt)}
                        </span>
                        <span className="ml-auto flex flex-wrap gap-[2ch]">
                            <Button
                                variant="ghost"
                                onClick={() => go(-1)}
                                disabled={images.length < 2}
                            >
                                <span aria-hidden>←</span> {s.previous}
                            </Button>
                            <Button
                                variant="ghost"
                                onClick={() => go(1)}
                                disabled={images.length < 2}
                            >
                                {s.next} <span aria-hidden>→</span>
                            </Button>
                            <Button onClick={openExternal}>
                                <span aria-hidden>o</span> {s.open}
                            </Button>
                            <Button onClick={download}>
                                <span aria-hidden>d</span> {s.download}
                            </Button>
                        </span>
                    </div>
                </>
            )}
        </Dialog>
    );
}

function ViewerAction({
    icon,
    label,
    onClick,
}: {
    icon: 'share' | 'download' | 'external';
    label: string;
    onClick(): void;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            className="flex min-h-[48px] min-w-[64px] flex-col items-center justify-center gap-1 rounded-box text-[0.85em] outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white"
        >
            <Icon name={icon} large />
            {label}
        </button>
    );
}
