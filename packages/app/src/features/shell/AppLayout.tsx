import { Outlet } from '@tanstack/react-router';
import { TooltipProvider } from '@petal/ui';
import { closeOverlay, overlay } from '#app/lib/overlays';
import { RealtimeProvider } from '#app/lib/realtime';
import { useServices } from '#app/lib/services';
import { IncomingCalls } from '#app/features/dms/IncomingCalls';
import { NewDmDialog } from '#app/features/dms/NewDmDialog';
import { NavPane } from '#app/features/nav/NavPane';
import { CallBar } from '#app/features/voice/CallBar';
import { RemoteAudio } from '#app/features/voice/RemoteAudio';
import { CreateServerDialog } from '#app/features/servers/dialogs/CreateServerDialog';
import { CommandPalette } from './CommandPalette';
import { KeysHelp } from './KeysHelp';
import { StatusLine } from './StatusLine';
import { useMe } from './useMe';
import { useShortcuts } from './useShortcuts';

function Shortcuts() {
    useShortcuts();
    return null;
}

function ServerDialogs() {
    const current = overlay.use();
    return (
        <>
            <CreateServerDialog
                open={current === 'create-server' || current === 'join-server'}
                initialStep={current === 'join-server' ? 'join' : 'choose'}
                onOpenChange={(open) => !open && closeOverlay()}
            />
            <NewDmDialog
                open={current === 'new-dm'}
                onOpenChange={(open) => !open && closeOverlay()}
            />
        </>
    );
}

export function AppLayout() {
    const me = useMe();
    const { platform } = useServices();
    return (
        <RealtimeProvider meId={me.id}>
            <TooltipProvider>
                <div className="flex h-screen flex-col overflow-hidden">
                    {platform.kind === 'desktop' && platform.os === 'mac' && (
                        <div className="h-7 shrink-0 border-b border-line text-center leading-7 text-dim">
                            <span className="text-accent">✿</span> petal
                        </div>
                    )}
                    <div className="flex min-h-0 flex-1">
                        <NavPane />
                        <div className="flex min-w-0 flex-1">
                            <Outlet />
                        </div>
                    </div>
                    <CallBar />
                    <StatusLine />
                </div>
                <RemoteAudio />
                <Shortcuts />
                <CommandPalette />
                <KeysHelp />
                <ServerDialogs />
                <IncomingCalls />
            </TooltipProvider>
        </RealtimeProvider>
    );
}
