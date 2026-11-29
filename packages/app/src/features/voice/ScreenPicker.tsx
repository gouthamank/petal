import { useEffect, useState } from 'react';
import { Button, Check, cn, Dialog, DialogFooter, Notice, Tabs } from '@petal/ui';
import { createStore } from '#app/lib/store';
import { useServices } from '#app/lib/services';
import type { ScreenPick, ScreenPickRequest } from '#app/platform/types';

interface Pending {
    request: ScreenPickRequest;
    resolve(pick: ScreenPick | null): void;
}

const pending = createStore<Pending | null>(null);

export function ScreenPicker() {
    const { platform } = useServices();
    const current = pending.use();
    const [kind, setKind] = useState<'screen' | 'window'>('screen');
    const [selected, setSelected] = useState<string | null>(null);
    const [audio, setAudio] = useState(false);

    useEffect(
        () =>
            platform.onScreenPick?.(
                (request) =>
                    new Promise((resolve) => {
                        pending.get()?.resolve(null);
                        pending.set({ request, resolve });
                    }),
            ),
        [platform],
    );

    useEffect(() => {
        if (!current) return;
        const first = current.request.sources.find((s) => s.kind === 'screen');
        setKind(first ? 'screen' : 'window');
        setSelected(first?.id ?? current.request.sources[0]?.id ?? null);
        setAudio(false);
    }, [current]);

    const finish = (pick: ScreenPick | null) => {
        current?.resolve(pick);
        pending.set(null);
    };

    const sources = current?.request.sources.filter((s) => s.kind === kind) ?? [];
    const blocked = current && ['denied', 'restricted'].includes(current.request.permission);

    return (
        <Dialog
            open={!!current}
            onOpenChange={(open) => !open && finish(null)}
            title="share your screen"
            className="max-w-[96ch]"
        >
            {blocked && (
                <Notice tone="error">
                    petal needs screen recording permission. allow it in system settings, then
                    restart petal.{' '}
                    {platform.openPrivacySettings && (
                        <Button
                            variant="ghost"
                            onClick={() => platform.openPrivacySettings?.('screen')}
                        >
                            open settings
                        </Button>
                    )}
                </Notice>
            )}
            <Tabs
                value={kind}
                onChange={(k) => {
                    setKind(k);
                    setSelected(current?.request.sources.find((s) => s.kind === k)?.id ?? null);
                }}
                tabs={[
                    { value: 'screen', label: 'screens' },
                    { value: 'window', label: 'windows' },
                ]}
            />
            <div
                role="listbox"
                aria-label={kind === 'screen' ? 'Screens' : 'Windows'}
                className="grid grid-cols-[repeat(auto-fill,minmax(24ch,1fr))] gap-[2ch]"
            >
                {sources.map((s) => (
                    <button
                        key={s.id}
                        type="button"
                        role="option"
                        aria-selected={s.id === selected}
                        onClick={() => setSelected(s.id)}
                        onDoubleClick={() => finish({ sourceId: s.id, audio })}
                        className={cn(
                            'flex flex-col gap-1 rounded-box border p-1 text-left outline-none',
                            s.id === selected
                                ? 'border-accent'
                                : 'border-line hover:border-dim focus-visible:border-accent',
                        )}
                    >
                        <img
                            src={s.thumbnail}
                            alt=""
                            className="aspect-video w-full rounded-[3px] bg-bg-3 object-contain"
                        />
                        <span className="flex min-w-0 items-center gap-[1ch]">
                            {s.icon && <img src={s.icon} alt="" className="size-4 shrink-0" />}
                            <span className="truncate">{s.name}</span>
                        </span>
                    </button>
                ))}
                {!sources.length && <p className="text-dim">nothing to share here.</p>}
            </div>
            <DialogFooter>
                {current?.request.audio && (
                    <span className="mr-auto">
                        <Check checked={audio} onChange={setAudio}>
                            share system audio
                        </Check>
                    </span>
                )}
                <Button variant="ghost" onClick={() => finish(null)}>
                    cancel
                </Button>
                <Button
                    variant="primary"
                    disabled={!selected}
                    onClick={() => selected && finish({ sourceId: selected, audio })}
                >
                    share
                </Button>
            </DialogFooter>
        </Dialog>
    );
}
