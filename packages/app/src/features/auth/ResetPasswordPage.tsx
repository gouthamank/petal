import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { Button, Field, Input, Notice } from '@petal/ui';
import { resetPasswordRoute } from '../../router';
import { useServices } from '../../lib/services';
import { AuthCard, linkClass } from './AuthLayout';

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
            ← back to sign in
        </Link>
    );

    if (!token || linkError) {
        return (
            <AuthCard title="link expired" footer={footer}>
                <Notice tone="error">this reset link is invalid or has expired.</Notice>
                <Link to="/forgot-password" className={linkClass}>
                    request a new link
                </Link>
            </AuthCard>
        );
    }

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (password !== confirm) {
            setError('passwords do not match.');
            return;
        }
        setPending(true);
        setError(null);
        const result = await auth.resetPassword({ newPassword: password, token });
        setPending(false);
        if (result.error) {
            setError(result.error.message ?? 'could not reset the password.');
            return;
        }
        queryClient.clear();
        await navigate({ to: '/sign-in', search: { notice: 'password-reset' } });
    };

    return (
        <AuthCard title="choose a new password" footer={footer}>
            {error && <Notice tone="error">{error}</Notice>}
            <form onSubmit={submit} className="flex flex-col gap-4">
                <Field label="new password" hint="at least 8 characters">
                    <Input
                        type="password"
                        autoComplete="new-password"
                        required
                        minLength={8}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                    />
                </Field>
                <Field label="confirm password">
                    <Input
                        type="password"
                        autoComplete="new-password"
                        required
                        value={confirm}
                        onChange={(e) => setConfirm(e.target.value)}
                    />
                </Field>
                <div className="flex justify-end">
                    <Button type="submit" variant="primary" disabled={pending}>
                        {pending ? 'saving…' : 'save password'}
                    </Button>
                </div>
            </form>
        </AuthCard>
    );
}
