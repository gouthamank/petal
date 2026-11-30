import { strings } from '@petal/strings';
import { Button } from './Button';
import { Dialog, DialogFooter } from './Dialog';

const s = strings.ui.unsaved;

export function UnsavedBar({
    saving,
    error,
    onReset,
    onSave,
}: {
    saving: boolean;
    error?: string | null;
    onReset(): void;
    onSave(): void;
}) {
    return (
        <div
            role="region"
            aria-label={s.message}
            className="petal-unsaved flex animate-rise flex-wrap items-center gap-x-[2ch] gap-y-1 rounded-box border border-warn/60 bg-bg-2 px-[1ch] py-1.5"
        >
            <div className="flex min-w-0 flex-1 flex-col">
                <span className="petal-unsaved-message text-warn">
                    <span aria-hidden className="tui-only">
                        !{' '}
                    </span>
                    {s.message}
                </span>
                {error && (
                    <span role="alert" className="text-err">
                        {error}
                    </span>
                )}
            </div>
            <span className="flex gap-[1ch]">
                <Button variant="ghost" disabled={saving} onClick={onReset}>
                    {s.reset}
                </Button>
                <Button variant="primary" disabled={saving} onClick={onSave}>
                    {s.save}
                </Button>
            </span>
        </div>
    );
}

export function UnsavedConfirm({
    open,
    saving,
    onKeep,
    onDiscard,
    onSave,
}: {
    open: boolean;
    saving: boolean;
    onKeep(): void;
    onDiscard(): void;
    onSave(): void;
}) {
    return (
        <Dialog
            open={open}
            onOpenChange={(next) => !next && onKeep()}
            title={s.confirmTitle}
            className="max-w-[48ch]"
        >
            <p>{s.confirmBody}</p>
            <DialogFooter>
                <Button variant="ghost" onClick={onKeep}>
                    {s.keep}
                </Button>
                <Button variant="danger" disabled={saving} onClick={onDiscard}>
                    {s.discard}
                </Button>
                <Button variant="primary" disabled={saving} onClick={onSave}>
                    {s.save}
                </Button>
            </DialogFooter>
        </Dialog>
    );
}
