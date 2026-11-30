import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useParams, useRouterState } from '@tanstack/react-router';
import { Avatar, cn } from '@petal/ui';
import { dmTitle } from '@petal/protocol';
import { dmsQuery } from '#app/lib/dms';
import { prefs } from '#app/lib/prefs';
import { serverQuery } from '#app/lib/queries';
import { useRealtime } from '#app/lib/realtime';
import { useServices } from '#app/lib/services';
import { status } from '#app/lib/status';
import { updateReady } from '#app/lib/updates';
import { StatusMenu } from '#app/features/dms/StatusMenu';
import { isTyping } from './useShortcuts';
import { useMe } from './useMe';

function useInsertMode() {
    const [insert, setInsert] = useState(() => isTyping(document.activeElement));
    useEffect(() => {
        const update = () => setInsert(isTyping(document.activeElement));
        const later = () => setTimeout(update, 0);
        window.addEventListener('focusin', update);
        window.addEventListener('focusout', later);
        return () => {
            window.removeEventListener('focusin', update);
            window.removeEventListener('focusout', later);
        };
    }, []);
    return insert;
}

function Location() {
    const { api } = useServices();
    const { serverId, channelId } = useParams({ strict: false });
    const path = useRouterState({ select: (s) => s.location.pathname });
    const me = useMe();
    const detail = useQuery({ ...serverQuery(api, serverId ?? ''), enabled: !!serverId }).data;
    const dm = useQuery({ ...dmsQuery(api), enabled: path.startsWith('/dm/') }).data?.find(
        (d) => d.id === channelId,
    );
    if (dm) {
        return (
            <>
                direct <span className="text-dim">›</span> {dm.kind === 'dm' ? '@' : '&'}
                {dmTitle(dm, me.id)}
            </>
        );
    }
    if (!serverId) return <>{path.startsWith('/settings') ? 'settings' : 'home'}</>;
    const channel = detail?.channels.find((c) => c.id === channelId);
    return (
        <>
            {detail && (
                <Avatar
                    name={detail.server.name}
                    src={api.assetUrl(detail.server.icon)}
                    size={14}
                    className="mr-[1ch] -translate-y-px align-middle"
                />
            )}
            {detail?.server.name ?? '…'}
            {channel && (
                <>
                    {' '}
                    <span className="text-dim">›</span> {channel.type === 'text' ? '#' : '♪ '}
                    {channel.name}
                </>
            )}
        </>
    );
}

export function StatusLine() {
    const { state } = useRealtime();
    const message = status.use();
    const vim = prefs.use().vimKeys;
    const insert = useInsertMode();
    const { platform } = useServices();
    const update = updateReady.use();

    return (
        <footer
            className="petal-statusline flex shrink-0 overflow-hidden border-t border-line whitespace-nowrap"
            aria-label="Status"
        >
            {vim && (
                <span className="bg-accent px-[1ch] font-bold text-accent-ink">
                    {insert ? 'INSERT' : 'NORMAL'}
                </span>
            )}
            <span className="border-r border-line px-[1ch]">
                <Location />
            </span>
            <span
                role="status"
                className={cn(
                    'min-w-0 flex-1 truncate px-[1ch]',
                    !message && 'text-dim',
                    message?.tone === 'error' && 'text-err',
                    message?.tone === 'success' && 'text-ok',
                )}
            >
                {message?.text ?? 'ready'}
            </span>
            {update && platform.updates && (
                <button
                    type="button"
                    onClick={() => platform.updates?.install()}
                    className="animate-fade-in border-l border-line px-[1ch] text-accent outline-none hover:bg-bg-2 focus-visible:bg-select"
                >
                    ↑ update {update} ready · restart
                </button>
            )}
            {state !== 'online' && (
                <span
                    role="status"
                    aria-label="Connection"
                    className={cn(
                        'animate-fade-in border-l border-line px-[1ch]',
                        state === 'offline' ? 'text-warn' : 'text-dim',
                    )}
                >
                    ○ {state === 'offline' ? 'reconnecting…' : 'connecting…'}
                </span>
            )}
            <StatusMenu />
        </footer>
    );
}
