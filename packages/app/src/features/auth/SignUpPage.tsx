import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { suggestUsername } from '@petal/protocol';
import { strings } from '@petal/strings';
import { Button, Field, Input, Notice } from '@petal/ui';
import { configQuery } from '#app/lib/queries';
import { useServices } from '#app/lib/services';
import { AuthCard, linkClass } from './AuthLayout';
import { OAuthButtons } from './OAuthButtons';
import { UsernameField, useUsernameCheck } from './UsernameField';

const s = strings.auth;

export function SignUpPage() {
    const { auth, api } = useServices();
    const config = useQuery(configQuery(api)).data;
    const navigate = useNavigate();
    const [name, setName] = useState('');
    const [username, setUsername] = useState('');
    const [usernameEdited, setUsernameEdited] = useState(false);
    const usernameState = useUsernameCheck(username);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!config) return;
        setPending(true);
        setError(null);
        const { error } = await auth.signUp.email({
            name: name.trim(),
            username: username.trim().toLowerCase(),
            email,
            password,
            callbackURL: config.appUrl,
        });
        setPending(false);
        if (error) {
            setError(error.message ?? s.signUp.failed);
            return;
        }
        await navigate({ to: '/verify-email', search: { email } });
    };

    return (
        <AuthCard
            title={s.signUp.title}
            subtitle={s.signUp.subtitle}
            footer={
                <>
                    {s.signUp.haveAccount}{' '}
                    <Link to="/sign-in" className={linkClass}>
                        {s.signUp.signIn}
                    </Link>
                </>
            }
        >
            {error && <Notice tone="error">{error}</Notice>}
            <form onSubmit={submit} className="flex flex-col gap-4">
                <Field label={s.fields.displayName}>
                    <Input
                        autoComplete="nickname"
                        required
                        maxLength={32}
                        value={name}
                        onChange={(e) => {
                            setName(e.target.value);
                            if (!usernameEdited)
                                setUsername(
                                    e.target.value.trim() ? suggestUsername(e.target.value) : '',
                                );
                        }}
                    />
                </Field>
                <UsernameField
                    value={username}
                    onChange={(v) => {
                        setUsername(v);
                        setUsernameEdited(true);
                    }}
                    state={usernameState}
                />
                <Field label={s.fields.email}>
                    <Input
                        type="email"
                        autoComplete="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                    />
                </Field>
                <Field label={s.fields.password} hint={s.fields.passwordHint}>
                    <Input
                        type="password"
                        autoComplete="new-password"
                        required
                        minLength={8}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                    />
                </Field>
                <div className="flex justify-end">
                    <Button
                        type="submit"
                        variant="primary"
                        disabled={
                            pending ||
                            !config ||
                            usernameState === 'taken' ||
                            usernameState === 'invalid'
                        }
                    >
                        {pending ? s.signUp.pending : s.signUp.submit}
                    </Button>
                </div>
            </form>
            <OAuthButtons />
        </AuthCard>
    );
}
