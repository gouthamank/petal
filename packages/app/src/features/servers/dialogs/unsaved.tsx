import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { UnsavedBar, UnsavedConfirm } from '@petal/ui';
import { errorMessage } from '#app/lib/errors';

interface Edit {
    save(): Promise<void>;
    reset(): void;
}

interface Unsaved {
    register(edit: Edit | null): void;
    guard(action: () => void): void;
    save(): Promise<boolean>;
}

const UnsavedContext = createContext<Unsaved | null>(null);

export function useUnsaved() {
    const [edit, setEdit] = useState<Edit | null>(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState<{ action(): void } | null>(null);

    const register = useCallback((next: Edit | null) => {
        setEdit(next);
        if (!next) setError(null);
    }, []);

    const save = async () => {
        if (!edit) return true;
        setSaving(true);
        setError(null);
        try {
            await edit.save();
            return true;
        } catch (err) {
            setError(errorMessage(err));
            return false;
        } finally {
            setSaving(false);
        }
    };

    const guard = (action: () => void) => {
        if (edit) setPending({ action });
        else action();
    };

    const leave = (discard: boolean) => async () => {
        const next = pending;
        if (!discard && !(await save())) return setPending(null);
        if (discard) edit?.reset();
        setPending(null);
        next?.action();
    };

    const value: Unsaved = { register, guard, save };
    const footer = (
        <>
            {edit && (
                <UnsavedBar
                    saving={saving}
                    error={error}
                    onReset={() => edit.reset()}
                    onSave={() => void save()}
                />
            )}
            <UnsavedConfirm
                open={!!pending}
                saving={saving}
                onKeep={() => setPending(null)}
                onDiscard={() => void leave(true)()}
                onSave={() => void leave(false)()}
            />
        </>
    );
    return { value, guard, footer, Provider: UnsavedContext.Provider };
}

function useScope() {
    const scope = useContext(UnsavedContext);
    if (!scope) throw new Error('useUnsavedEdit needs an unsaved scope');
    return scope;
}

export function useUnsavedEdit({
    dirty,
    save,
    reset,
}: {
    dirty: boolean;
    save(): Promise<void>;
    reset(): void;
}) {
    const scope = useScope();
    const { register } = scope;
    const latest = useRef({ save, reset });
    useEffect(() => {
        latest.current = { save, reset };
    });
    useEffect(() => {
        register(
            dirty
                ? { save: () => latest.current.save(), reset: () => latest.current.reset() }
                : null,
        );
    }, [dirty, register]);
    useEffect(() => () => register(null), [register]);
    return scope;
}

export function useUnsavedGuard() {
    return useScope().guard;
}
