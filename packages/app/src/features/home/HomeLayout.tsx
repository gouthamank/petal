import { Link, Outlet } from '@tanstack/react-router';
import { Home, MessageCircle, UserRound } from 'lucide-react';
import { Sidebar } from '../shell/Sidebar';

const item =
    'flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm text-muted hover:bg-surface-2 hover:text-ink';

export function HomeLayout() {
    return (
        <>
            <Sidebar header={<span className="px-4 text-sm font-semibold">Home</span>}>
                <nav className="flex flex-col gap-0.5">
                    <Link
                        to="/"
                        className={item}
                        activeOptions={{ exact: true }}
                        activeProps={{ className: 'bg-surface-2 text-ink' }}
                    >
                        <Home size={16} /> Overview
                    </Link>
                    <Link
                        to="/settings/profile"
                        className={item}
                        activeProps={{ className: 'bg-surface-2 text-ink' }}
                    >
                        <UserRound size={16} /> Profile
                    </Link>
                </nav>
                <div className="mt-6 px-2.5 text-[11px] font-semibold tracking-wide text-muted uppercase">
                    Direct messages
                </div>
                <div className="mt-2 flex items-center gap-2 px-2.5 text-xs text-muted">
                    <MessageCircle size={14} /> Coming soon
                </div>
            </Sidebar>
            <main className="min-w-0 flex-1 overflow-y-auto bg-surface">
                <Outlet />
            </main>
        </>
    );
}
