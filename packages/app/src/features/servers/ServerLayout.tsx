import { Outlet } from '@tanstack/react-router';

export function ServerLayout() {
    return (
        <main className="flex min-w-0 flex-1 flex-col">
            <Outlet />
        </main>
    );
}
