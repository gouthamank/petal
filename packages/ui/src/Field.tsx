import { cloneElement, useId, type ReactElement, type ReactNode } from 'react';

export interface FieldProps {
    label: ReactNode;
    error?: string | null;
    hint?: ReactNode;
    children: ReactElement<{ id?: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }>;
}

export function Field({ label, error, hint, children }: FieldProps) {
    const id = useId();
    const noteId = `${id}-note`;
    const note = error ?? hint;
    return (
        <div className="flex flex-col gap-1">
            <label htmlFor={id} className="text-dim">
                {label}
            </label>
            {cloneElement(children, {
                id,
                'aria-invalid': error ? true : undefined,
                'aria-describedby': note ? noteId : undefined,
            })}
            {note && (
                <p id={noteId} className={error ? 'text-err' : 'text-dim'}>
                    {error ? '✗ ' : ''}
                    {note}
                </p>
            )}
        </div>
    );
}
