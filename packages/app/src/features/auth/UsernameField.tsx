import { useEffect, useState, type ReactNode } from 'react';
import { usernameSchema, type UsernameAvailability } from '@petal/protocol';
import { fill, strings } from '@petal/strings';
import { Field, Icon, Input } from '@petal/ui';
import { useServices } from '#app/lib/services';

const s = strings.auth.username;

export type UsernameState = 'idle' | 'checking' | 'available' | 'taken' | 'invalid';

export function useUsernameCheck(value: string, current?: string): UsernameState {
    const { api } = useServices();
    const [state, setState] = useState<UsernameState>('idle');
    useEffect(() => {
        const trimmed = value.trim();
        if (!trimmed || trimmed.toLowerCase() === current) return setState('idle');
        const parsed = usernameSchema.safeParse(trimmed);
        if (!parsed.success) return setState('invalid');
        setState('checking');
        let live = true;
        const timer = setTimeout(() => {
            api.get<UsernameAvailability>(`/api/usernames/${encodeURIComponent(parsed.data)}`)
                .then((r) => live && setState(r.available ? 'available' : 'taken'))
                .catch(() => live && setState('idle'));
        }, 300);
        return () => {
            live = false;
            clearTimeout(timer);
        };
    }, [api, value, current]);
    return state;
}

export function UsernameField({
    value,
    onChange,
    state,
    autoFocus,
    hint = s.hint,
    aside,
}: {
    value: string;
    onChange(value: string): void;
    state: UsernameState;
    autoFocus?: boolean;
    hint?: string;
    aside?: ReactNode;
}) {
    const note =
        state === 'checking' ? (
            s.checking
        ) : state === 'available' ? (
            <span className="text-ok">
                <Icon name="check" /> {fill(s.available, { username: value.trim().toLowerCase() })}
            </span>
        ) : (
            hint
        );
    const error = state === 'taken' ? s.taken : state === 'invalid' ? s.invalid : null;
    return (
        <Field label={s.label} hint={note} error={error} aside={aside}>
            <Input
                autoComplete="username"
                autoCapitalize="none"
                enterKeyHint="next"
                spellCheck={false}
                required
                maxLength={32}
                autoFocus={autoFocus}
                value={value}
                onChange={(e) => onChange(e.target.value.replace(/^@+/, ''))}
                adornment="@"
            />
        </Field>
    );
}
