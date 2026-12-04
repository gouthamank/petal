import { Navigate } from '@tanstack/react-router';
import { strings } from '@petal/strings';
import { Content, rich } from '#app/lib/rich';
import { usePermissions } from './useServer';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { ServerNav } from '#app/features/nav/ServerNav';

const s = strings.servers.empty;

export function ServerIndexPage() {
    const { detail, can } = usePermissions();
    const { server } = detail;
    const phone = useMediaQuery(PHONE);
    if (phone) {
        return (
            <nav
                aria-label={strings.nav.label}
                className="petal-sidebar min-h-0 flex-1 overflow-y-auto pb-4 [&_.petal-row]:min-h-[48px] [&_.petal-row]:px-[2ch] [&_.petal-section-head]:mt-5 [&_.petal-section-head]:px-[2ch] [&_.petal-voice-row]:min-h-[40px] [&_.petal-voice-row]:pr-[2ch] [&_.petal-voice-row]:pl-[5ch]"
            >
                <ServerNav />
            </nav>
        );
    }
    const first = detail.channels.find((c) => c.type === 'text') ?? detail.channels[0];
    if (first)
        return (
            <Navigate
                to="/servers/$serverId/$channelId"
                params={{ serverId: server.id, channelId: first.id }}
                replace
            />
        );
    return (
        <div className="m-auto flex max-w-[52ch] animate-rise flex-col gap-1 px-[2ch] text-center">
            <p className="text-dim">
                ── {rich(s.title, { server: <Content>{server.name}</Content> })} ──
            </p>
            <p>{can('manageChannels') ? s.canCreate : s.cannotCreate}</p>
        </div>
    );
}
