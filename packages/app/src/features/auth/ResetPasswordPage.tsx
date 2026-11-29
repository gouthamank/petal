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
            Back to sign in
        </Link>
    );

    if (!token || linkError) {
        return (
            <AuthCard title="Link expired" footer={footer}>
                <Notice tone="error">This reset link is invalid or has expired.</Notice>
                <Link to="/forgot-password" className={`${linkClass} text-center text-sm`}>
                    Request a new link
                </Link>
            </AuthCard>
        );
    }

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (password !== confirm) {
            setError('Passwords do not match.');
            return;
        }
        setPending(true);
        setError(null);
        const result = await auth.resetPassword({ newPassword: password, token });
        setPending(false);
        if (result.error) {
            setError(result.error.message ?? 'Could not reset the password.');
            return;
        }
        queryClient.clear();
        await navigate({ to: '/sign-in', search: { notice: 'password-reset' } });
    };

    return (
        <AuthCard title="Choose a new password" footer={footer}>
            {error && <Notice tone="error">{error}</Notice>}
            <form onSubmit={submit} className="flex flex-col gap-4">
                <Field label="New password" hint="At least 8 characters">
                    <Input
                        type="password"
                        autoComplete="new-password"
                        required
                        minLength={8}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                    />
                </Field>
                <Field label="Confirm password">
                    <Input
                        type="password"
                        autoComplete="new-password"
                        required
                        value={confirm}
                        onChange={(e) => setConfirm(e.target.value)}
                    />
                </Field>
                <Button type="submit" disabled={pending}>
                    {pending ? 'Saving…' : 'Save password'}
                </Button>
            </form>
        </AuthCard>
    );
}
