import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Outlet } from '@tanstack/react-router';
import { strings } from '@petal/strings';
import { Box, Button, cn, Icon, Input, PetalMark, type InputProps } from '@petal/ui';
import { TitleBar } from '#app/features/shell/TitleBar';
import { PHONE, useMediaQuery } from '#app/lib/media';
import type { Platform } from '#app/platform/types';

export function AuthLayout() {
    const phone = useMediaQuery(PHONE);
    if (phone)
        return (
            <div className="flex min-h-[100dvh] flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
                <main className="flex flex-1 animate-view-in flex-col px-[20px] pt-5 pb-6">
                    <div className="mb-7 flex items-center gap-[1ch] font-bold">
                        <PetalMark className="text-[18px]" />
                        {strings.auth.brand}
                    </div>
                    <Outlet />
                </main>
            </div>
        );
    return (
        <div className="flex min-h-screen flex-col">
            <TitleBar />
            <main className="grid flex-1 place-items-center px-[2ch] py-12">
                <div className="w-full max-w-[52ch] animate-rise">
                    <div className="mb-6 text-center">
                        <PetalMark /> <span className="font-bold">{strings.auth.brand}</span>
                    </div>
                    <Outlet />
                </div>
            </main>
        </div>
    );
}

// Phones get the page itself as the form; desktop keeps the card.
export function AuthCard({
    title,
    subtitle,
    lead,
    children,
    footer,
}: {
    title?: string;
    subtitle?: ReactNode;
    lead?: ReactNode;
    children: ReactNode;
    footer?: ReactNode;
}) {
    const phone = useMediaQuery(PHONE);
    if (phone)
        return (
            <div className="flex flex-1 flex-col">
                {lead}
                {title && <h1 className="text-[22px] leading-tight font-bold">{title}</h1>}
                {subtitle && <p className="mt-2 text-dim">{subtitle}</p>}
                <div className="mt-6 flex flex-1 flex-col gap-4">{children}</div>
                {footer && <div className="mt-6 text-center text-dim">{footer}</div>}
            </div>
        );
    return (
        <>
            <Box
                title={title && <h1 className="font-bold text-fg">{title}</h1>}
                className="flex flex-col gap-4"
            >
                {lead}
                {subtitle && <p className="text-dim">{subtitle}</p>}
                {children}
            </Box>
            {footer && <div className="mt-4 text-center text-dim">{footer}</div>}
        </>
    );
}

// A full-width, thumb-sized button on phones; the bracketed TUI button elsewhere.
export function AuthButton({
    primary = false,
    className,
    children,
    type = 'button',
    ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean }) {
    const phone = useMediaQuery(PHONE);
    if (!phone)
        return (
            <Button
                type={type}
                variant={primary ? 'primary' : 'default'}
                className={className}
                {...props}
            >
                {children}
            </Button>
        );
    return (
        <button
            type={type}
            className={cn(
                'flex min-h-[48px] w-full items-center justify-center gap-[1ch] rounded-box px-[2ch] outline-none focus-visible:ring-2 focus-visible:ring-fg disabled:opacity-50',
                primary
                    ? 'bg-accent font-bold text-accent-ink hover:brightness-110'
                    : 'border border-line text-fg hover:bg-bg-2',
                className,
            )}
            {...props}
        >
            {children}
        </button>
    );
}

export function PasswordInput(props: Omit<InputProps, 'type'>) {
    const [shown, setShown] = useState(false);
    return (
        <span className="relative block">
            <Input type={shown ? 'text' : 'password'} className="pr-[5ch]" {...props} />
            <button
                type="button"
                aria-label={shown ? strings.auth.hidePassword : strings.auth.showPassword}
                aria-pressed={shown}
                onClick={() => setShown((v) => !v)}
                className="absolute inset-y-0 right-0 grid w-[44px] place-items-center text-dim outline-none hover:text-fg focus-visible:text-accent"
            >
                <Icon name={shown ? 'hidden' : 'eye'} />
            </button>
        </span>
    );
}

export const linkClass = 'text-accent underline-offset-4 hover:underline';

export const safeRedirect = (path?: string) =>
    path?.startsWith('/') && !path.startsWith('//') ? path : undefined;

// Where the verification link returns to. The desktop app's lands on a server page that hands the
// browser's new session back to the app (and falls back to the web app); everyone else's on the web app.
export const verifyCallback = (
    platform: Platform,
    appUrl: string,
    redirect: string | undefined,
): string => (platform.kind === 'desktop' ? '/api/desktop/verified' : `${appUrl}${redirect ?? ''}`);
