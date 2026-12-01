import { Suspense } from 'react';
import { Outlet, useParams } from '@tanstack/react-router';
import { strings } from '@petal/strings';
import { TooltipProvider } from '@petal/ui';
import { closeOverlay, overlay } from '#app/lib/overlays';
import { RealtimeProvider } from '#app/lib/realtime';
import { IncomingCalls } from '#app/features/dms/IncomingCalls';
import { NewDmDialog } from '#app/features/dms/NewDmDialog';
import { InspectorWindow } from '#app/features/voice/InspectorWindow';
import { ScreenPicker } from '#app/features/voice/ScreenPicker';
import { NavPane, NavToggle } from '#app/features/nav/NavPane';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { CallBar } from '#app/features/voice/CallBar';
import { RemoteAudio } from '#app/features/voice/RemoteAudio';
import { CreateServerDialog } from '#app/features/servers/dialogs/CreateServerDialog';
import { CommandPalette } from './CommandPalette';
import { KeysHelp } from './KeysHelp';
import { Pending } from './Pending';
import { PlatformSync } from './PlatformSync';
import { Location, StatusLine } from './StatusLine';
import { TitleBar } from './TitleBar';
import { useMe } from './useMe';
import { usePortal } from './usePortal';
import { useShortcuts } from './useShortcuts';
import { usePushToTalk } from '#app/features/voice/usePushToTalk';
import { FormattingHelp } from '#app/features/chat/FormattingHelp';
import { SettingsLayer } from '#app/features/settings/SettingsPage';

// Channel and DM pages carry the nav toggle in their own header; everything else gets this strip on phones.
function PhoneStrip() {
    const phone = useMediaQuery(PHONE);
    const { channelId } = useParams({ strict: false });
    if (!phone || channelId) return null;
    return (
        <header className="flex shrink-0 items-baseline gap-[1ch] border-b border-line px-[2ch] py-1.5 whitespace-nowrap">
            <NavToggle />
            <span className="min-w-0 truncate font-bold">
                <Location />
            </span>
        </header>
    );
}

function Portal() {
    const portal = usePortal();
    return (
        <div key={portal} className="flex min-w-0 flex-1 animate-portal-in flex-col">
            <PhoneStrip />
            <div className="flex min-h-0 min-w-0 flex-1 *:min-w-0">
                <Suspense fallback={<Pending variant="page" />}>
                    <Outlet />
                </Suspense>
            </div>
        </div>
    );
}

// First tab stop: lands in the message box when there is one, otherwise the page content.
function SkipLink() {
    return (
        <nav aria-label={strings.shell.skip}>
            <a
                href="#main"
                onClick={(e) => {
                    e.preventDefault();
                    const target =
                        document.querySelector<HTMLElement>('[data-composer]') ??
                        document.querySelector<HTMLElement>('main');
                    if (!target) return;
                    if (!target.matches('textarea')) target.tabIndex = -1;
                    target.focus();
                }}
                className="sr-only fixed top-1 left-1 z-[70] bg-accent px-[1ch] text-accent-ink focus:not-sr-only"
            >
                {strings.shell.skip}
            </a>
        </nav>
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
                    <SkipLink />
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
