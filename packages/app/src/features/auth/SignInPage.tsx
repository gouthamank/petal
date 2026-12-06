import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { strings } from '@petal/strings';
import { cn, Field, Input, Notice } from '@petal/ui';
import { signInRoute } from '#app/router';
import { refreshMe } from '#app/lib/session';
import { useServices } from '#app/lib/services';
import { authCode } from '#app/lib/auth';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { AuthButton, AuthCard, linkClass, PasswordInput, safeRedirect } from './AuthLayout';
import { OAuthButtons } from './OAuthButtons';

const s = strings.auth;

export function SignInPage() {
    const services = useServices();
    const navigate = useNavigate();
    const search = signInRoute.useSearch();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [unverified, setUnverified] = useState(false);
    const [pending, setPending] = useState(false);
    const phone = useMediaQuery(PHONE);
    const redirect = safeRedirect(search.redirect);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setPending(true);
        setError(null);
        setUnverified(false);
        const { error } = await services.auth.signIn.email({ email, password });
        setPending(false);
        if (error) {
            if (error.code === authCode('EMAIL_NOT_VERIFIED')) setUnverified(true);
            else setError(error.message ?? s.signIn.failed);
            return;
        }
        await refreshMe(services);
        await navigate({ to: redirect ?? '/' });
    };

    return (
        <AuthCard
            title={s.signIn.title}
            footer={
                <>
                    {s.signIn.newHere}{' '}
                    <Link to="/sign-up" search={{ redirect }} className={linkClass}>
                        {s.signIn.createAccount}
                    </Link>
                </>
            }
        >
            {search.notice && (
                <Notice tone={search.notice === 'expired' ? 'info' : 'success'}>
                    {s.signIn.notices[search.notice]}
                </Notice>
            )}
            {search.error && !error && <Notice tone="error">{s.signIn.providerFailed}</Notice>}
            {error && <Notice tone="error">{error}</Notice>}
            {unverified && (
                <Notice tone="error">
                    {s.signIn.unverified}{' '}
                    <Link
                        to="/verify-email"
                        search={{ email }}
                        className="underline underline-offset-4"
                    >
                        {s.signIn.resend}
                    </Link>
                </Notice>
            )}
            <form onSubmit={submit} className="flex flex-col gap-4">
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
                <Field label={s.fields.password}>
                    <PasswordInput
                        autoComplete="current-password"
                        enterKeyHint="go"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                    />
                </Field>
                <div
                    className={cn(
                        'flex',
                        phone ? 'flex-col gap-4' : 'items-center justify-between',
                    )}
                >
                    <Link
                        to="/forgot-password"
                        className={cn(linkClass, phone && '-mt-1 self-end')}
                    >
                        {s.signIn.forgot}
                    </Link>
                    <AuthButton type="submit" primary disabled={pending}>
                        {pending ? s.signIn.pending : s.signIn.submit}
                    </AuthButton>
                </div>
            </form>
            <OAuthButtons redirect={redirect} />
        </AuthCard>
    );
}
