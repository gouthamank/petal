import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { Button, Field, Input, Notice } from '@petal/ui';
import { signInRoute } from '../../router';
import { refreshMe } from '../../lib/session';
import { useServices } from '../../lib/services';
import { AuthCard, linkClass } from './AuthLayout';
import { OAuthButtons } from './OAuthButtons';

const notices = {
    'password-reset': 'password updated. sign in with your new password.',
    'signed-out': 'you have been signed out.',
};

export function SignInPage() {
    const services = useServices();
    const navigate = useNavigate();
    const search = signInRoute.useSearch();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [unverified, setUnverified] = useState(false);
    const [pending, setPending] = useState(false);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setPending(true);
        setError(null);
        setUnverified(false);
        const { error } = await services.auth.signIn.email({ email, password });
        setPending(false);
        if (error) {
            if (error.code === 'EMAIL_NOT_VERIFIED') setUnverified(true);
            else setError(error.message ?? 'sign-in failed.');
            return;
        }
        await refreshMe(services);
        await navigate({ to: search.redirect?.startsWith('/') ? search.redirect : '/' });
    };

    return (
        <AuthCard
            title="sign in"
            subtitle="welcome back"
            footer={
                <>
                    new to petal?{' '}
                    <Link to="/sign-up" className={linkClass}>
                        create an account
                    </Link>
                </>
            }
        >
            {search.notice && <Notice tone="success">{notices[search.notice]}</Notice>}
            {search.error && !error && (
                <Notice tone="error">sign-in with that provider failed.</Notice>
            )}
            {error && <Notice tone="error">{error}</Notice>}
            {unverified && (
                <Notice tone="error">
                    verify your email before signing in.{' '}
                    <Link
                        to="/verify-email"
                        search={{ email }}
                        className="underline underline-offset-4"
                    >
                        resend the link
                    </Link>
                </Notice>
            )}
            <form onSubmit={submit} className="flex flex-col gap-4">
                <Field label="email">
                    <Input
                        type="email"
                        autoComplete="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                    />
                </Field>
                <Field label="password">
                    <Input
                        type="password"
                        autoComplete="current-password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                    />
                </Field>
                <div className="flex items-center justify-between">
                    <Link to="/forgot-password" className={linkClass}>
                        forgot password?
                    </Link>
                    <Button type="submit" variant="primary" disabled={pending}>
                        {pending ? 'signing in…' : 'sign in'}
                    </Button>
                </div>
            </form>
            <OAuthButtons />
        </AuthCard>
    );
}
