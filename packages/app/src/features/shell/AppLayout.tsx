import { Suspense } from 'react';
import { Outlet } from '@tanstack/react-router';
import { TooltipProvider } from '@petal/ui';
import { closeOverlay, overlay } from '#app/lib/overlays';
import { RealtimeProvider } from '#app/lib/realtime';
import { IncomingCalls } from '#app/features/dms/IncomingCalls';
import { NewDmDialog } from '#app/features/dms/NewDmDialog';
import { InspectorWindow } from '#app/features/voice/InspectorWindow';
import { ScreenPicker } from '#app/features/voice/ScreenPicker';
import { NavPane } from '#app/features/nav/NavPane';
import { CallBar } from '#app/features/voice/CallBar';
import { RemoteAudio } from '#app/features/voice/RemoteAudio';
import { CreateServerDialog } from '#app/features/servers/dialogs/CreateServerDialog';
import { CommandPalette } from './CommandPalette';
import { KeysHelp } from './KeysHelp';
import { Pending } from './Pending';
import { PlatformSync } from './PlatformSync';
import { StatusLine } from './StatusLine';
import { TitleBar } from './TitleBar';
import { useMe } from './useMe';
import { usePortal } from './usePortal';
import { useShortcuts } from './useShortcuts';
import { usePushToTalk } from '#app/features/voice/usePushToTalk';
import { FormattingHelp } from '#app/features/chat/FormattingHelp';
import { SettingsLayer } from '#app/features/settings/SettingsPage';

function Portal() {
    const portal = usePortal();
    return (
        <div key={portal} className="flex min-w-0 flex-1 animate-portal-in">
            <Suspense fallback={<Pending variant="page" />}>
                <Outlet />
            </Suspense>
        </div>
    );
}

function Shortcuts() {
    useShortcuts();
    usePushToTalk();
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
    return (
        <RealtimeProvider meId={me.id}>
            <TooltipProvider>
                <div className="flex h-screen flex-col overflow-hidden">
                    <TitleBar />
                    <div className="flex min-h-0 flex-1">
                        <NavPane />
                        <Portal />
                    </div>
                    <CallBar />
                    <StatusLine />
                </div>
                <RemoteAudio />
                <Shortcuts />
                <CommandPalette />
                <KeysHelp />
                <FormattingHelp />
                <SettingsLayer />
                <ServerDialogs />
                <IncomingCalls />
                <ScreenPicker />
                <InspectorWindow />
                <PlatformSync />
            </TooltipProvider>
        </RealtimeProvider>
    );
}
