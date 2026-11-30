import type { ReactNode } from 'react';
import { Outlet } from '@tanstack/react-router';
import { strings } from '@petal/strings';
import { Box } from '@petal/ui';
import { TitleBar } from '#app/features/shell/TitleBar';

export function AuthLayout() {
    return (
        <div className="flex min-h-screen flex-col">
            <TitleBar />
            <main className="grid flex-1 place-items-center px-[2ch] py-12">
                <div className="w-full max-w-[52ch] animate-rise">
                    <div className="mb-6 text-center">
                        <span className="text-accent" aria-hidden>
                            ✿
                        </span>{' '}
                        <span className="font-bold">{strings.auth.brand}</span>
                    </div>
                    <Outlet />
                </div>
            </main>
        </div>
    );
}

export function AuthCard({
    title,
    subtitle,
    children,
    footer,
}: {
    title: string;
    subtitle?: ReactNode;
    children: ReactNode;
    footer?: ReactNode;
}) {
    return (
        <>
            <Box
                title={<h1 className="font-bold text-fg">{title}</h1>}
                className="flex flex-col gap-4"
            >
                {subtitle && <p className="text-dim">{subtitle}</p>}
                {children}
            </Box>
            {footer && <div className="mt-4 text-center text-dim">{footer}</div>}
        </>
    );
}

export const linkClass = 'text-accent underline-offset-4 hover:underline';
