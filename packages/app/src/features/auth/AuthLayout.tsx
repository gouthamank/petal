import type { ReactNode } from 'react';
import { Outlet } from '@tanstack/react-router';
import { Card, PetalMark } from '@petal/ui';

export function AuthLayout() {
    return (
        <main className="grid min-h-screen place-items-center px-4 py-12">
            <div className="w-full max-w-sm">
                <div className="mb-8 flex flex-col items-center gap-2">
                    <PetalMark size={44} />
                    <span className="text-lg font-semibold tracking-tight">Petal</span>
                </div>
                <Outlet />
            </div>
        </main>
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
            <Card className="flex flex-col gap-5">
                <div className="flex flex-col gap-1 text-center">
                    <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
                    {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
                </div>
                {children}
            </Card>
            {footer && <div className="mt-5 text-center text-sm text-muted">{footer}</div>}
        </>
    );
}

export const linkClass = 'font-medium text-accent hover:underline underline-offset-4';
