import { Link } from '@tanstack/react-router';
import { Settings } from 'lucide-react';
import { Avatar, cn, Tooltip } from '@petal/ui';
import { useRealtime } from '../../lib/realtime';
import { useServices } from '../../lib/services';
import { useMe } from './useMe';

const stateLabel = { connecting: 'Connecting…', online: 'Online', offline: 'Reconnecting…' };

export function UserPanel() {
    const { api } = useServices();
    const me = useMe();
    const { state } = useRealtime();
    return (
        <div className="flex items-center gap-2.5 border-t border-line px-3 py-2.5">
            <div className="relative">
                <Avatar name={me.name} src={api.assetUrl(me.image)} size={32} />
                <span
                    className={cn(
                        'absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-bg',
                        state === 'online'
                            ? 'bg-success'
                            : state === 'offline'
                              ? 'bg-danger'
                              : 'bg-muted',
                    )}
                />
            </div>
            <div className="min-w-0 flex-1 leading-tight">
                <div className="truncate text-sm font-medium">{me.name}</div>
                <div className="truncate text-xs text-muted">{stateLabel[state]}</div>
            </div>
            <Tooltip content="Settings">
                <Link
                    to="/settings/profile"
                    aria-label="Settings"
                    className="rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-ink"
                >
                    <Settings size={16} />
                </Link>
            </Tooltip>
        </div>
    );
}
