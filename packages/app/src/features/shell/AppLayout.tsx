import { Suspense } from 'react';
import { Outlet } from '@tanstack/react-router';
import { strings } from '@petal/strings';
import { cn, TooltipProvider } from '@petal/ui';
import { closeOverlay, overlay } from '#app/lib/overlays';
import { RealtimeProvider } from '#app/lib/realtime';
import { IncomingCalls } from '#app/features/dms/IncomingCalls';
import { NewDmDialog } from '#app/features/dms/NewDmDialog';
import { InspectorWindow } from '#app/features/voice/InspectorWindow';
import { ScreenPicker } from '#app/features/voice/ScreenPicker';
import { NavPane } from '#app/features/nav/NavPane';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { CallBar } from '#app/features/voice/CallBar';
import { RemoteAudio } from '#app/features/voice/RemoteAudio';
import { voice } from '#app/voice/store';
import { CreateServerDialog } from '#app/features/servers/dialogs/CreateServerDialog';
import { CommandPalette } from './CommandPalette';
import { KeysHelp } from './KeysHelp';
import { Pending } from './Pending';
import { PlatformSync } from './PlatformSync';
import { PhoneBanner, PhoneToast } from './PhoneNotices';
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
        <div key={portal} className="flex min-w-0 flex-1 animate-portal-in flex-col">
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

// The phone and desktop shells swap on resize; voice, audio and drafts live outside them and carry over.
export function AppLayout() {
    const me = useMe();
    const phone = useMediaQuery(PHONE);
    // The call bar pads itself for the home indicator, so the spacer only stands in without it.
    const status = voice.use().status;
    const calling = status !== 'idle' && status !== 'error';
    return (
        <RealtimeProvider meId={me.id}>
            <TooltipProvider>
                {/* Phones draw under the browser's bars and notch, so edges keep clear of them. */}
                <div
                    className={cn(
                        'flex h-dvh flex-col overflow-hidden',
                        phone &&
                            'pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]',
                    )}
                >
                    <SkipLink />
                    <TitleBar />
                    {phone && <PhoneBanner />}
                    <div className="flex min-h-0 flex-1">
                        {!phone && <NavPane />}
                        <Portal />
                    </div>
                    {phone && <PhoneToast />}
                    {/* Clips the call bar's slide so it rises from behind the status line. */}
                    <div className="shrink-0 overflow-hidden">
                        <CallBar />
                    </div>
                    {!phone && <StatusLine />}
                    {phone && !calling && (
                        <div aria-hidden className="h-[env(safe-area-inset-bottom)] shrink-0" />
                    )}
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
