import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { strings } from '@petal/strings';
import { Field, Notice } from '@petal/ui';
import { resetPasswordRoute } from '#app/router';
import { useServices } from '#app/lib/services';
import { AuthButton, AuthCard, linkClass, PasswordInput } from './AuthLayout';

const s = strings.auth;

export function ResetPasswordPage() {
    const { auth, queryClient } = useServices();
    const navigate = useNavigate();
    const { token, error: linkError } = resetPasswordRoute.useSearch();
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);

    const footer = (
        <Link to="/sign-in" className={linkClass}>
            <span aria-hidden>← </span>
            {s.backToSignIn}
        </Link>
    );

    if (!token || linkError) {
        return (
            <AuthCard title={s.reset.expiredTitle} footer={footer}>
                <Notice tone="error">{s.reset.invalid}</Notice>
                <Link to="/forgot-password" className={linkClass}>
                    {s.reset.requestNew}
                </Link>
            </AuthCard>
        );
    }

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (password !== confirm) {
            setError(s.reset.mismatch);
            return;
        }
        setPending(true);
        setError(null);
        const result = await auth.resetPassword({ newPassword: password, token });
        setPending(false);
        if (result.error) {
            setError(result.error.message ?? s.reset.failed);
            return;
        }
        queryClient.clear();
        await navigate({ to: '/sign-in', search: { notice: 'password-reset' } });
    };

    return (
        <AuthCard title={s.reset.title} footer={footer}>
            {error && <Notice tone="error">{error}</Notice>}
            <form onSubmit={submit} className="flex flex-col gap-4">
                <Field label={s.reset.newPassword} hint={s.fields.passwordHint}>
                    <PasswordInput
                        autoComplete="new-password"
                        enterKeyHint="next"
                        required
                        minLength={8}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                    />
                </Field>
                <Field label={s.reset.confirm}>
                    <PasswordInput
                        autoComplete="new-password"
                        enterKeyHint="go"
                        required
                        value={confirm}
                        onChange={(e) => setConfirm(e.target.value)}
                    />
                </Field>
                <div className="flex justify-end">
                    <AuthButton type="submit" primary disabled={pending}>
                        {pending ? s.reset.pending : s.reset.submit}
                    </AuthButton>
                </div>
            </form>
        </AuthCard>
    );
}
