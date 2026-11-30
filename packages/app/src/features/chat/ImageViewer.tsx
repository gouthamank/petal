import { useEffect, useMemo, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { strings } from '@petal/strings';
import { Button, Dialog } from '@petal/ui';
import { timelineQuery, type Scope } from '#app/lib/messages';
import { Content } from '#app/lib/rich';
import { useServices } from '#app/lib/services';
import { viewer, viewerScope } from '#app/lib/viewer';
import { fileSize, time } from './format';

const s = strings.chat.viewer;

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
