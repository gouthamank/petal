import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useParams, useRouterState } from '@tanstack/react-router';
import { Avatar, cn } from '@petal/ui';
import { dmTitle } from '@petal/protocol';
import { strings } from '@petal/strings';
import { dmsQuery } from '#app/lib/dms';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { prefs } from '#app/lib/prefs';
import { serverQuery } from '#app/lib/queries';
import { Content } from '#app/lib/rich';
import { useRealtime } from '#app/lib/realtime';
import { useServices } from '#app/lib/services';
import { status } from '#app/lib/status';
import { updateReady } from '#app/lib/updates';
import { newerAvailable } from '#app/lib/upgrade';
import { StatusMenu } from '#app/features/dms/StatusMenu';
import { isTyping } from './useShortcuts';
import { useMe } from './useMe';
import { voice } from '#app/voice/store';

const s = strings.shell;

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

export function Location() {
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
                {s.location.direct} <span className="text-dim">›</span>{' '}
                {dm.kind === 'dm' ? '@' : '&'}
                <Content>{dmTitle(dm, me.id)}</Content>
            </>
        );
    }
    if (!serverId) return <>{s.location.home}</>;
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
            {detail ? <Content>{detail.server.name}</Content> : '…'}
            {channel && (
                <>
                    {' '}
                    <span className="text-dim">›</span> {channel.type === 'text' ? '#' : '♪ '}
                    <Content>{channel.name}</Content>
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
    const newer = newerAvailable.use();
    const phone = useMediaQuery(PHONE);
    const call = voice.use().status;

    return (
        <footer
            className="petal-statusline flex shrink-0 overflow-hidden border-t border-line whitespace-nowrap"
            aria-label={s.status.label}
        >
            {vim && (
                <span className="bg-accent px-[1ch] font-bold text-accent-ink">
                    <Content>{insert ? s.status.insert : s.status.normal}</Content>
                </span>
            )}
            {!phone && (
                <span className="min-w-0 truncate border-r border-line px-[1ch]">
                    <Location />
                </span>
            )}
            <span
                role="status"
                className={cn(
                    'min-w-0 flex-1 truncate px-[1ch]',
                    !message && 'text-dim',
                    !message && phone && 'invisible',
                    message?.tone === 'error' && 'text-err',
                    message?.tone === 'success' && 'text-ok',
                )}
            >
                {message?.text ?? s.status.ready}
            </span>
            {newer && !platform.updates && (
                <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="animate-fade-in border-l border-line px-[1ch] text-accent outline-none hover:bg-bg-2 focus-visible:bg-select"
                >
                    <span aria-hidden>↑</span> {s.status.newer}
                </button>
            )}
            {update && platform.updates && (
                <button
                    type="button"
                    onClick={() => platform.updates?.install()}
                    className="animate-fade-in border-l border-line px-[1ch] text-accent outline-none hover:bg-bg-2 focus-visible:bg-select"
                >
                    <span aria-hidden>↑</span> {s.status.update(update)}
                </button>
            )}
            {phone && (call === 'joining' || call === 'reconnecting') && (
                <span
                    role="status"
                    className="animate-fade-in border-l border-line px-[1ch] text-warn"
                >
                    ☏ {strings.voice.bar.status[call]}
                </span>
            )}
            {state !== 'online' && (
                <span
                    role="status"
                    aria-label={s.status.connection}
                    className={cn(
                        'animate-fade-in border-l border-line px-[1ch]',
                        state === 'offline' ? 'text-warn' : 'text-dim',
                    )}
                >
                    ○ {state === 'offline' ? s.status.reconnecting : s.status.connecting}
                </span>
            )}
            <StatusMenu />
        </footer>
    );
}
