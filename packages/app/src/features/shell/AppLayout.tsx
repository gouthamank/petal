import { Link, Outlet } from '@tanstack/react-router';
import { Avatar, PetalMark } from '@petal/ui';
import { useServices } from '../../lib/services';
import { useMe } from './useMe';

export function AppLayout() {
    const { api } = useServices();
    const me = useMe();
    return (
        <div className="flex min-h-screen flex-col">
            <header className="flex h-14 items-center justify-between border-b border-line px-5 in-data-[platform=desktop-mac]:pl-20">
                <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight">
                    <PetalMark size={24} />
                    Petal
                </Link>
                <Link
                    to="/settings/profile"
                    className="flex items-center gap-2 rounded-full py-1 pr-3 pl-1 text-sm hover:bg-surface-2"
                >
                    <Avatar name={me.name} src={api.assetUrl(me.image)} size={28} />
                    {me.name}
                </Link>
            </header>
            <main className="flex-1">
                <Outlet />
            </main>
        </div>
    );
}
