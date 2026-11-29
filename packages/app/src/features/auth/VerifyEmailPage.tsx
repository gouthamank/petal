import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Notice } from '@petal/ui';
import { verifyEmailRoute } from '../../router';
import { configQuery } from '../../lib/queries';
import { useServices } from '../../lib/services';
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
            title="Check your inbox"
            subtitle={
                email ? (
                    <>
                        We sent a verification link to{' '}
                        <span className="font-medium text-ink">{email}</span>
                    </>
                ) : (
                    'We sent you a verification link'
                )
            }
            footer={
                <Link to="/sign-in" className={linkClass}>
                    Back to sign in
                </Link>
            }
        >
            {platform.kind === 'desktop' && (
                <Notice>
                    The link opens in your browser. Once verified, come back here and sign in.
                </Notice>
            )}
            {status === 'sent' && <Notice tone="success">Sent. Check your inbox again.</Notice>}
            {status === 'error' && (
                <Notice tone="error">Could not send the email. Try again shortly.</Notice>
            )}
            {email && (
                <Button
                    variant="quiet"
                    onClick={() => void resend()}
                    disabled={status === 'sending' || !config}
                >
                    {status === 'sending' ? 'Sending…' : 'Resend email'}
                </Button>
            )}
        </AuthCard>
    );
}
