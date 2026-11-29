import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Notice } from '@petal/ui';
import { verifyEmailRoute } from '#app/router';
import { configQuery } from '#app/lib/queries';
import { useServices } from '#app/lib/services';
import { AuthCard, linkClass } from './AuthLayout';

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
            title="check your inbox"
            subtitle={
                email ? (
                    <>
                        we sent a verification link to <span className="text-fg">{email}</span>
                    </>
                ) : (
                    'we sent you a verification link'
                )
            }
            footer={
                <Link to="/sign-in" className={linkClass}>
                    ← back to sign in
                </Link>
            }
        >
            <p className="text-dim">
                if this email already has an account, the mail says so and links to sign in instead.
            </p>
            {platform.kind === 'desktop' && (
                <Notice>
                    the link opens in your browser. once verified, come back and sign in.
                </Notice>
            )}
            {status === 'sent' && <Notice tone="success">sent. check your inbox again.</Notice>}
            {status === 'error' && (
                <Notice tone="error">could not send the email. try again shortly.</Notice>
            )}
            {email && (
                <div>
                    <Button
                        onClick={() => void resend()}
                        disabled={status === 'sending' || !config}
                    >
                        {status === 'sending' ? 'sending…' : 'resend email'}
                    </Button>
                </div>
            )}
        </AuthCard>
    );
}
