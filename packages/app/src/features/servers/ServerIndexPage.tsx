import { can } from '@petal/protocol';
import { strings } from '@petal/strings';
import { Content, rich } from '#app/lib/rich';
import { useServer } from './useServer';

const s = strings.servers.empty;

export function ServerIndexPage() {
    const { server, role } = useServer();
    return (
        <div className="m-auto flex max-w-[52ch] animate-rise flex-col gap-1 px-[2ch] text-center">
            <p className="text-dim">
                ── {rich(s.title, { server: <Content>{server.name}</Content> })} ──
            </p>
            <p>{can(role, 'channel:manage') ? s.canCreate : s.cannotCreate}</p>
        </div>
    );
}
