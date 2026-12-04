import { useEffect, useState } from 'react';
import type { Attachment } from '@petal/protocol';
import { strings } from '@petal/strings';
import { cn, Icon, Spinner } from '@petal/ui';
import { ApiError } from '#app/lib/api';
import { errorMessage } from '#app/lib/errors';
import { useServices } from '#app/lib/services';
import { flash } from '#app/lib/status';
import { fileSize } from './format';

const s = strings.chat.composer;
const access = strings.servers.access;

export interface Upload {
    key: string;
    file: File;
    attachment?: Attachment;
    error?: string;
    // Added while offline; starts once the connection is back.
    waiting?: boolean;
}

export function useUploads({
    channelId,
    canAttach,
    offline,
    registerFileDrop,
}: {
    channelId: string;
    canAttach: boolean;
    offline: boolean;
    registerFileDrop(fn: (files: File[]) => void): void;
}) {
    const services = useServices();
    const [uploads, setUploads] = useState<Upload[]>([]);

    const patchUpload = (key: string, patch: Partial<Upload>) =>
        setUploads((u) => u.map((x) => (x.key === key ? { ...x, ...patch } : x)));

    const startUpload = (key: string, file: File) => {
        patchUpload(key, { waiting: false, error: undefined });
        const form = new FormData();
        form.append('file', file);
        services.api
            .post<Attachment>(`/api/channels/${channelId}/attachments`, form)
            .then((attachment) => patchUpload(key, { attachment }))
            .catch((err: unknown) =>
                // A dropped network surfaces as the browser's own wording, which differs per browser.
                patchUpload(key, {
                    error: err instanceof ApiError ? errorMessage(err) : s.uploadFailed,
                }),
            );
    };

    const addFiles = (files: File[]) => {
        if (!canAttach) return flash(access.cannotAttach, 'error');
        for (const file of files) {
            const key = `${file.name}-${file.size}-${Math.random()}`;
            setUploads((u) => [...u, { key, file, waiting: offline }]);
            if (!offline) startUpload(key, file);
        }
    };

    useEffect(() => {
        if (offline) return;
        for (const u of uploads) if (u.waiting) startUpload(u.key, u.file);
        // Only the connection coming back should start held uploads.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [offline]);

    useEffect(() => {
        registerFileDrop(addFiles);
    });

    const remove = (u: Upload) => {
        setUploads((list) => list.filter((x) => x.key !== u.key));
        if (u.attachment) {
            services.api.delete(`/api/attachments/${u.attachment.id}`).catch(() => {});
        }
    };

    return {
        uploads,
        addFiles,
        retry: (u: Upload) => startUpload(u.key, u.file),
        remove,
        clear: () => setUploads([]),
        uploading: uploads.some((u) => !u.attachment && !u.error),
        waiting: uploads.some((u) => u.waiting),
    };
}

export function UploadChips({
    uploads,
    offline,
    onRetry,
    onRemove,
}: {
    uploads: Upload[];
    offline: boolean;
    onRetry(upload: Upload): void;
    onRemove(upload: Upload): void;
}) {
    return (
        <div className="flex flex-wrap gap-[1ch] px-[1ch] pb-1">
            {uploads.map((u) => (
                <span
                    key={u.key}
                    className={cn(
                        'inline-flex max-w-[40ch] animate-slide-in gap-[1ch] rounded-[4px] border px-[1ch]',
                        u.error ? 'border-err/60 text-err' : 'border-line text-dim',
                    )}
                >
                    {u.attachment ? (
                        <span className="text-accent">▣</span>
                    ) : u.error ? (
                        <Icon name="cross" />
                    ) : u.waiting ? (
                        <span aria-hidden>…</span>
                    ) : (
                        <Spinner />
                    )}
                    <span className="petal-content truncate">{u.file.name}</span>
                    <span className="shrink-0">
                        {u.error ?? (u.waiting ? s.waiting : fileSize(u.file.size))}
                    </span>
                    {u.error && !offline && (
                        <button
                            type="button"
                            aria-label={s.retryFile(u.file.name)}
                            onClick={() => onRetry(u)}
                            className="shrink-0 text-fg underline outline-none hover:text-accent focus-visible:text-accent"
                        >
                            {strings.common.retry}
                        </button>
                    )}
                    <button
                        type="button"
                        aria-label={s.removeFile(u.file.name)}
                        onClick={() => onRemove(u)}
                        className="hover:text-fg"
                    >
                        <Icon name="cross" />
                    </button>
                </span>
            ))}
        </div>
    );
}
