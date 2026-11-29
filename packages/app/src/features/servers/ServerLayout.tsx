import { Outlet } from '@tanstack/react-router';
import { ServerSidebar } from './ServerSidebar';

export function ServerLayout() {
    return (
        <>
            <ServerSidebar />
            <main className="flex min-w-0 flex-1 flex-col bg-surface">
                <Outlet />
            </main>
        </>
    );
}
