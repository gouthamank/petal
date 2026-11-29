import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { Button, Field, Input, Notice } from '@petal/ui';
import { signInRoute } from '../../router';
import { refreshMe } from '../../lib/session';
import { useServices } from '../../lib/services';
import { AuthCard, linkClass } from './AuthLayout';
import { OAuthButtons } from './OAuthButtons';

const notices = {
    'password-reset': 'Password updated. Sign in with your new password.',
    'signed-out': 'You have been signed out.',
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
            else setError(error.message ?? 'Sign-in failed.');
            return;
        }
        await refreshMe(services);
        await navigate({ to: search.redirect?.startsWith('/') ? search.redirect : '/' });
    };

    return (
        <AuthCard
            title="Welcome back"
            subtitle="Sign in to continue"
            footer={
                <>
                    New to Petal?{' '}
                    <Link to="/sign-up" className={linkClass}>
                        Create an account
                    </Link>
                </>
            }
        >
            {search.notice && <Notice tone="success">{notices[search.notice]}</Notice>}
            {search.error && !error && (
                <Notice tone="error">Sign-in with that provider failed.</Notice>
            )}
            {error && <Notice tone="error">{error}</Notice>}
            {unverified && (
                <Notice tone="error">
                    Verify your email before signing in.{' '}
                    <Link
                        to="/verify-email"
                        search={{ email }}
                        className="underline underline-offset-4"
                    >
                        Resend the link
                    </Link>
                </Notice>
            )}
            <form onSubmit={submit} className="flex flex-col gap-4">
                <Field label="Email">
                    <Input
                        type="email"
                        autoComplete="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                    />
                </Field>
                <Field label="Password">
                    <Input
                        type="password"
                        autoComplete="current-password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                    />
                </Field>
                <div className="-mt-1 text-right text-xs">
                    <Link to="/forgot-password" className={linkClass}>
                        Forgot password?
                    </Link>
                </div>
                <Button type="submit" disabled={pending}>
                    {pending ? 'Signing in…' : 'Sign in'}
                </Button>
            </form>
            <OAuthButtons />
        </AuthCard>
    );
}
