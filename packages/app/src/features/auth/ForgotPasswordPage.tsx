import { useState, type FormEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Field, Input, Notice } from '@petal/ui';
import { configQuery } from '../../lib/queries';
import { useServices } from '../../lib/services';
import { AuthCard, linkClass } from './AuthLayout';

export function ForgotPasswordPage() {
    const { auth, api } = useServices();
    const config = useQuery(configQuery(api)).data;
    const [email, setEmail] = useState('');
    const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!config) return;
        setStatus('sending');
        const { error } = await auth.requestPasswordReset({
            email,
            redirectTo: `${config.appUrl}/reset-password`,
        });
        setStatus(error ? 'error' : 'sent');
    };

    return (
        <AuthCard
            title="Reset your password"
            subtitle="We'll email you a link to choose a new one"
            footer={
                <Link to="/sign-in" className={linkClass}>
                    Back to sign in
                </Link>
            }
        >
            {status === 'sent' ? (
                <Notice tone="success">
                    If an account exists for {email}, a reset link is on its way.
                </Notice>
            ) : (
                <form onSubmit={submit} className="flex flex-col gap-4">
                    {status === 'error' && (
                        <Notice tone="error">Could not send the email. Try again shortly.</Notice>
                    )}
                    <Field label="Email">
                        <Input
                            type="email"
                            autoComplete="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                        />
                    </Field>
                    <Button type="submit" disabled={status === 'sending' || !config}>
                        {status === 'sending' ? 'Sending…' : 'Send reset link'}
                    </Button>
                </form>
            )}
        </AuthCard>
    );
}
