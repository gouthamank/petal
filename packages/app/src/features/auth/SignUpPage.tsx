import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Field, Input, Notice } from '@petal/ui';
import { configQuery } from '../../lib/queries';
import { useServices } from '../../lib/services';
import { AuthCard, linkClass } from './AuthLayout';
import { OAuthButtons } from './OAuthButtons';

export function SignUpPage() {
    const { auth, api } = useServices();
    const config = useQuery(configQuery(api)).data;
    const navigate = useNavigate();
    const [name, setName] = useState('');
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
            email,
            password,
            callbackURL: config.appUrl,
        });
        setPending(false);
        if (error) {
            setError(error.message ?? 'Could not create the account.');
            return;
        }
        await navigate({ to: '/verify-email', search: { email } });
    };

    return (
        <AuthCard
            title="Create your account"
            subtitle="It takes a few seconds"
            footer={
                <>
                    Already have an account?{' '}
                    <Link to="/sign-in" className={linkClass}>
                        Sign in
                    </Link>
                </>
            }
        >
            {error && <Notice tone="error">{error}</Notice>}
            <form onSubmit={submit} className="flex flex-col gap-4">
                <Field label="Display name">
                    <Input
                        autoComplete="nickname"
                        required
                        maxLength={32}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                    />
                </Field>
                <Field label="Email">
                    <Input
                        type="email"
                        autoComplete="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                    />
                </Field>
                <Field label="Password" hint="At least 8 characters">
                    <Input
                        type="password"
                        autoComplete="new-password"
                        required
                        minLength={8}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                    />
                </Field>
                <Button type="submit" disabled={pending || !config}>
                    {pending ? 'Creating account…' : 'Create account'}
                </Button>
            </form>
            <OAuthButtons />
        </AuthCard>
    );
}
