import { cloneElement, useId, type ReactElement, type ReactNode } from 'react';
import { Icon } from './Icon';

export interface FieldProps {
    label: ReactNode;
    error?: string | null;
    hint?: ReactNode;
    aside?: ReactNode;
    children: ReactElement<{ id?: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }>;
}

export function Field({ label, error, hint, aside, children }: FieldProps) {
    const id = useId();
    const noteId = `${id}-note`;
    const note = error ?? hint;
    const control = cloneElement(children, {
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': note ? noteId : undefined,
    });
    return (
        <div className="flex flex-col gap-1">
            <label htmlFor={id} className="text-dim">
                {label}
            </label>
            {aside ? (
                <div className="flex items-center gap-[2ch]">
                    <div className="min-w-0 flex-1">{control}</div>
                    {aside}
                </div>
            ) : (
                control
            )}
            {note && (
                <p id={noteId} className={error ? 'text-err' : 'text-dim'}>
                    {error && (
                        <>
                            <Icon name="cross" />{' '}
                        </>
                    )}
                    {note}
                </p>
            )}
        </div>
    );
}
