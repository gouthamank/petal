import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { strings } from '@petal/strings';
import { Button, Notice } from '@petal/ui';
import { verifyEmailRoute } from '#app/router';
import { configQuery } from '#app/lib/queries';
import { rich } from '#app/lib/rich';
import { useServices } from '#app/lib/services';
import { AuthCard, linkClass } from './AuthLayout';

const s = strings.auth;

export function VerifyEmailPage() {
    const { auth, api, platform } = useServices();
    const config = useQuery(configQuery(api)).data;
    const { email } = verifyEmailRoute.useSearch();
    const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

    const resend = async () => {
        if (!email || !config) return;
        setStatus('sending');
        const { error } = await auth.sendVerificationEmail({ email, callbackURL: config.appUrl });
        setStatus(error ? 'error' : 'sent');
    };

    return (
        <AuthCard
            title={s.verify.title}
            subtitle={
                email
                    ? rich(s.verify.sentTo, {
                          email: <span className="petal-content text-fg">{email}</span>,
                      })
                    : s.verify.sentNoEmail
            }
            footer={
                <Link to="/sign-in" className={linkClass}>
                    <span aria-hidden>← </span>
                    {s.backToSignIn}
                </Link>
            }
        >
            <p className="text-dim">{s.verify.existing}</p>
            {platform.kind === 'desktop' && <Notice>{s.verify.desktop}</Notice>}
            {status === 'sent' && <Notice tone="success">{s.verify.resent}</Notice>}
            {status === 'error' && <Notice tone="error">{s.sendFailed}</Notice>}
            {email && (
                <div>
                    <Button
                        onClick={() => void resend()}
                        disabled={status === 'sending' || !config}
                    >
                        {status === 'sending' ? s.sending : s.verify.resend}
                    </Button>
                </div>
            )}
        </AuthCard>
    );
}
