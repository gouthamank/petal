import { useState, type ReactNode } from 'react';
import { Link, useParams } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { cn, PetalMark, Tooltip } from '@petal/ui';
import { serversQuery } from '../../lib/queries';
import { useServices } from '../../lib/services';
import { CreateServerDialog } from '../servers/dialogs/CreateServerDialog';
import { ServerIcon } from './ServerIcon';

function RailItem({
    label,
    active,
    children,
}: {
    label: string;
    active: boolean;
    children: ReactNode;
}) {
    return (
        <div className="group relative flex w-full justify-center">
            <span
                className={cn(
                    'absolute top-1/2 left-0 w-1 -translate-y-1/2 rounded-r-full bg-ink transition-all',
                    active ? 'h-8' : 'h-0 group-hover:h-4',
                )}
            />
            <Tooltip content={label} side="right">
                {children}
            </Tooltip>
        </div>
    );
}

const tile = (active: boolean) =>
    cn(
        'flex h-11 w-11 items-center justify-center overflow-hidden transition-all',
        active ? 'rounded-xl ring-2 ring-accent' : 'rounded-2xl hover:rounded-xl',
    );

export function ServerRail() {
    const { api } = useServices();
    const servers = useSuspenseQuery(serversQuery(api)).data;
    const { serverId } = useParams({ strict: false });
    const [creating, setCreating] = useState(false);

    return (
        <nav className="flex w-[72px] shrink-0 flex-col items-center gap-2 overflow-y-auto border-r border-line bg-surface-2 py-3 in-data-[platform=desktop-mac]:pt-10">
            <RailItem label="Home" active={!serverId}>
                <Link to="/" className={cn(tile(!serverId), 'bg-surface')}>
                    <PetalMark size={26} />
                </Link>
            </RailItem>
            <div className="h-px w-8 bg-line" />
            {servers.map((server) => (
                <RailItem key={server.id} label={server.name} active={server.id === serverId}>
                    <Link
                        to="/servers/$serverId"
                        params={{ serverId: server.id }}
                        className={tile(server.id === serverId)}
                    >
                        <ServerIcon
                            name={server.name}
                            icon={server.icon}
                            className="h-full w-full"
                        />
                    </Link>
                </RailItem>
            ))}
            <RailItem label="Add a server" active={false}>
                <button
                    type="button"
                    onClick={() => setCreating(true)}
                    className={cn(
                        tile(false),
                        'bg-surface text-accent hover:bg-accent hover:text-on-accent',
                    )}
                    aria-label="Add a server"
                >
                    <Plus size={20} />
                </button>
            </RailItem>
            <CreateServerDialog open={creating} onOpenChange={setCreating} />
        </nav>
    );
}
