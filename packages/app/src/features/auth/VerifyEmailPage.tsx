import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { strings } from '@petal/strings';
import { Icon, Notice } from '@petal/ui';
import { verifyEmailRoute } from '#app/router';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { configQuery } from '#app/lib/queries';
import { rich } from '#app/lib/rich';
import { useServices } from '#app/lib/services';
import { AuthButton, AuthCard, linkClass, safeRedirect, verifyCallback } from './AuthLayout';

const s = strings.auth;
// The page opens right after a send, so the first resend waits too.
const COOLDOWN_S = 30;

function useCountdown(seconds: number) {
    const [until, setUntil] = useState(() => Date.now() + seconds * 1000);
    const [now, setNow] = useState(() => Date.now());
    const left = Math.max(0, Math.ceil((until - now) / 1000));
    useEffect(() => {
        if (!left) return;
        const t = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(t);
    }, [left]);
    const restart = () => {
        setUntil(Date.now() + seconds * 1000);
        setNow(Date.now());
    };
    return { left, restart };
}

export function VerifyEmailPage() {
    const { auth, api, platform } = useServices();
    const config = useQuery(configQuery(api)).data;
    const search = verifyEmailRoute.useSearch();
    const { email } = search;
    const redirect = safeRedirect(search.redirect);
    const phone = useMediaQuery(PHONE);
    const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
    const wait = useCountdown(COOLDOWN_S);

    const resend = async () => {
        if (!email || !config) return;
        setStatus('sending');
        const { error } = await auth.sendVerificationEmail({
            email,
            callbackURL: verifyCallback(platform, config.appUrl, redirect),
        });
        setStatus(error ? 'error' : 'sent');
        wait.restart();
    };

    return (
        <AuthCard
            lead={
                phone && (
                    <span className="mb-5 grid size-[64px] place-items-center rounded-[16px] bg-bg-3 text-accent [&_svg]:size-[30px]">
                        <Icon name="mail" />
                    </span>
                )
            }
            title={s.verify.title}
            subtitle={
                email
                    ? rich(s.verify.sentTo, {
                          email: <span className="petal-content font-bold text-fg">{email}</span>,
                      })
                    : s.verify.sentNoEmail
            }
            footer={
                phone ? (
                    <>
                        {s.verify.wrongAddress}{' '}
                        <Link to="/sign-up" search={{ redirect }} className={linkClass}>
                            {s.verify.goBack}
                        </Link>
                    </>
                ) : (
                    <Link to="/sign-in" search={{ redirect }} className={linkClass}>
                        <span aria-hidden>← </span>
                        {s.backToSignIn}
                    </Link>
                )
            }
        >
            <p className="text-dim">{s.verify.existing}</p>
            {platform.kind === 'desktop' && <Notice>{s.verify.desktop}</Notice>}
            {status === 'sent' && <Notice tone="success">{s.verify.resent}</Notice>}
            {status === 'error' && <Notice tone="error">{s.sendFailed}</Notice>}
            {email && (
                <div className={phone ? 'mt-auto' : undefined}>
                    <AuthButton
                        onClick={() => void resend()}
                        disabled={status === 'sending' || !config || wait.left > 0}
                    >
                        {status === 'sending'
                            ? s.sending
                            : wait.left
                              ? s.verify.resendIn(wait.left)
                              : s.verify.resend}
                    </AuthButton>
                </div>
            )}
        </AuthCard>
    );
}
