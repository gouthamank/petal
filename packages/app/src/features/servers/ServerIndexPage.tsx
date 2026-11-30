import { Navigate } from '@tanstack/react-router';
import { strings } from '@petal/strings';
import { Content, rich } from '#app/lib/rich';
import { usePermissions } from './useServer';

const s = strings.servers.empty;

export function ServerIndexPage() {
    const { detail, can } = usePermissions();
    const { server } = detail;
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
