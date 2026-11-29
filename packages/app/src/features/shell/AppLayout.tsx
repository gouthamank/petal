import { Outlet } from '@tanstack/react-router';
import { TooltipProvider } from '@petal/ui';
import { RealtimeProvider } from '../../lib/realtime';
import { ServerRail } from './ServerRail';
import { Toaster } from './Toaster';
import { useMe } from './useMe';

export function AppLayout() {
    const me = useMe();
    return (
        <RealtimeProvider meId={me.id}>
            <TooltipProvider>
                <div className="flex h-screen overflow-hidden">
                    <ServerRail />
                    <div className="flex min-w-0 flex-1">
                        <Outlet />
                    </div>
                </div>
                <Toaster />
            </TooltipProvider>
        </RealtimeProvider>
    );
}
