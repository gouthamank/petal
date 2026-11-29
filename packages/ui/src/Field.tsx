import { useId, type ReactElement, cloneElement } from 'react';

export interface FieldProps {
    label: string;
    error?: string | null;
    hint?: string;
    children: ReactElement<{ id?: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }>;
}

export function Field({ label, error, hint, children }: FieldProps) {
    const id = useId();
    const noteId = `${id}-note`;
    const note = error ?? hint;
    return (
        <div className="flex flex-col gap-1.5">
            <label htmlFor={id} className="text-xs font-medium text-muted">
                {label}
            </label>
            {cloneElement(children, {
                id,
                'aria-invalid': error ? true : undefined,
                'aria-describedby': note ? noteId : undefined,
            })}
            {note && (
                <p id={noteId} className={error ? 'text-xs text-danger' : 'text-xs text-muted'}>
                    {note}
                </p>
            )}
        </div>
    );
}
