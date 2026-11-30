import { useEffect, useState } from 'react';
import { strings } from '@petal/strings';
import { Button, Check, cn, Dialog, DialogFooter, Notice, Tabs } from '@petal/ui';
import { createStore } from '#app/lib/store';
import { useServices } from '#app/lib/services';
import type { ScreenPick, ScreenPickRequest } from '#app/platform/types';

interface Pending {
    request: ScreenPickRequest;
    resolve(pick: ScreenPick | null): void;
}

const s = strings.voice.picker;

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
        const first = current.request.sources.find((x) => x.kind === 'screen');
        setKind(first ? 'screen' : 'window');
        setSelected(first?.id ?? current.request.sources[0]?.id ?? null);
        setAudio(false);
    }, [current]);

    const finish = (pick: ScreenPick | null) => {
        current?.resolve(pick);
        pending.set(null);
    };

    const sources = current?.request.sources.filter((x) => x.kind === kind) ?? [];
    const blocked = current && ['denied', 'restricted'].includes(current.request.permission);

    return (
        <Dialog
            open={!!current}
            onOpenChange={(open) => !open && finish(null)}
            title={s.title}
            className="max-w-[96ch]"
        >
            {blocked && (
                <Notice tone="error">
                    {s.blocked}{' '}
                    {platform.openPrivacySettings && (
                        <Button
                            variant="ghost"
                            onClick={() => platform.openPrivacySettings?.('screen')}
                        >
                            {s.openSettings}
                        </Button>
                    )}
                </Notice>
            )}
            <Tabs
                value={kind}
                onChange={(k) => {
                    setKind(k);
                    setSelected(current?.request.sources.find((x) => x.kind === k)?.id ?? null);
                }}
                tabs={[
                    { value: 'screen', label: s.screens },
                    { value: 'window', label: s.windows },
                ]}
            />
            <div
                role="listbox"
                aria-label={kind === 'screen' ? s.screens : s.windows}
                className="grid grid-cols-[repeat(auto-fill,minmax(24ch,1fr))] gap-[2ch]"
            >
                {sources.map((source) => (
                    <button
                        key={source.id}
                        type="button"
                        role="option"
                        aria-selected={source.id === selected}
                        onClick={() => setSelected(source.id)}
                        onDoubleClick={() => finish({ sourceId: source.id, audio })}
                        className={cn(
                            'flex flex-col gap-1 rounded-box border p-1 text-left outline-none',
                            source.id === selected
                                ? 'border-accent'
                                : 'border-line hover:border-dim focus-visible:border-accent',
                        )}
                    >
                        <img
                            src={source.thumbnail}
                            alt=""
                            className="aspect-video w-full rounded-[3px] bg-bg-3 object-contain"
                        />
                        <span className="flex min-w-0 items-center gap-[1ch]">
                            {source.icon && (
                                <img src={source.icon} alt="" className="size-4 shrink-0" />
                            )}
                            <span className="petal-content truncate">{source.name}</span>
                        </span>
                    </button>
                ))}
                {!sources.length && <p className="text-dim">{s.empty}</p>}
            </div>
            <DialogFooter>
                {current?.request.audio && (
                    <span className="mr-auto">
                        <Check checked={audio} onChange={setAudio}>
                            {s.systemAudio}
                        </Check>
                    </span>
                )}
                <Button variant="ghost" onClick={() => finish(null)}>
                    {strings.common.cancel}
                </Button>
                <Button
                    variant="primary"
                    disabled={!selected}
                    onClick={() => selected && finish({ sourceId: selected, audio })}
                >
                    {s.share}
                </Button>
            </DialogFooter>
        </Dialog>
    );
}
