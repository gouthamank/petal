import { useState, type FormEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { strings } from '@petal/strings';
import { Field, Input, Notice } from '@petal/ui';
import { configQuery } from '#app/lib/queries';
import { Content, rich } from '#app/lib/rich';
import { useServices } from '#app/lib/services';
import { AuthButton, AuthCard, linkClass } from './AuthLayout';

const s = strings.auth;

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
            title={s.forgot.title}
            subtitle={s.forgot.subtitle}
            footer={
                <Link to="/sign-in" className={linkClass}>
                    <span aria-hidden>← </span>
                    {s.backToSignIn}
                </Link>
            }
        >
            {status === 'sent' ? (
                <Notice tone="success">
                    {rich(s.forgot.sent, { email: <Content>{email}</Content> })}
                </Notice>
            ) : (
                <form onSubmit={submit} className="flex flex-col gap-4">
                    {status === 'error' && <Notice tone="error">{s.sendFailed}</Notice>}
                    <Field label={s.fields.email}>
                        <Input
                            type="email"
                            autoComplete="email"
                            autoCapitalize="none"
                            enterKeyHint="send"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                        />
                    </Field>
                    <div className="flex justify-end">
                        <AuthButton
                            type="submit"
                            primary
                            disabled={status === 'sending' || !config}
                        >
                            {status === 'sending' ? s.sending : s.forgot.submit}
                        </AuthButton>
                    </div>
                </form>
            )}
        </AuthCard>
    );
}
