import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { suggestUsername } from '@petal/protocol';
import { strings } from '@petal/strings';
import { Field, Input, Notice } from '@petal/ui';
import { configQuery } from '#app/lib/queries';
import { useServices } from '#app/lib/services';
import { signUpRoute } from '#app/router';
import {
    AuthButton,
    AuthCard,
    linkClass,
    PasswordInput,
    safeRedirect,
    verifyCallback,
} from './AuthLayout';
import { OAuthButtons } from './OAuthButtons';
import { UsernameField, useUsernameCheck } from './UsernameField';

const s = strings.auth;

export function SignUpPage() {
    const { auth, api, platform } = useServices();
    const config = useQuery(configQuery(api)).data;
    const navigate = useNavigate();
    const redirect = safeRedirect(signUpRoute.useSearch().redirect);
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
            callbackURL: verifyCallback(platform, config.appUrl, redirect),
        });
        setPending(false);
        if (error) {
            setError(error.message ?? s.signUp.failed);
            return;
        }
        await navigate({ to: '/verify-email', search: { email, redirect } });
    };

    return (
        <AuthCard
            title={s.signUp.title}
            footer={
                <>
                    {s.signUp.haveAccount}{' '}
                    <Link to="/sign-in" search={{ redirect }} className={linkClass}>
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
                        enterKeyHint="next"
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
                        autoCapitalize="none"
                        enterKeyHint="next"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                    />
                </Field>
                <Field label={s.fields.password} hint={s.fields.passwordHint}>
                    <PasswordInput
                        autoComplete="new-password"
                        enterKeyHint="go"
                        required
                        minLength={8}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                    />
                </Field>
                <div className="flex justify-end">
                    <AuthButton
                        type="submit"
                        primary
                        disabled={
                            pending ||
                            !config ||
                            usernameState === 'taken' ||
                            usernameState === 'invalid'
                        }
                    >
                        {pending ? s.signUp.pending : s.signUp.submit}
                    </AuthButton>
                </div>
            </form>
            <OAuthButtons redirect={redirect} />
        </AuthCard>
    );
}
