import { Link, useParams, useRouter } from '@tanstack/react-router';
import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { dmTitle } from '@petal/protocol';
import { cn, IconButton } from '@petal/ui';
import { dmsQuery, isDmUnread, removeDm } from '../../lib/dms';
import { errorMessage } from '../../lib/errors';
import { openOverlay } from '../../lib/overlays';
import { useServices } from '../../lib/services';
import { flash } from '../../lib/status';
import { participants } from '../../voice/store';
import { activeRowClass, rowClass, SectionHead } from '../nav/NavPane';
import { useMe } from '../shell/useMe';
import { PresenceGlyph } from './PresenceGlyph';

export function DmNav() {
    const { api } = useServices();
    const qc = useQueryClient();
    const router = useRouter();
    const me = useMe();
    const dms = useSuspenseQuery(dmsQuery(api)).data;
    const { channelId } = useParams({ strict: false });
    const calls = participants.use();

    const close = async (id: string) => {
        try {
            await api.delete(`/api/dms/${id}`);
            removeDm(qc, id);
            if (channelId === id) void router.navigate({ to: '/' });
        } catch (err) {
            flash(errorMessage(err), 'error');
        }
    };

    return (
        <>
            <SectionHead
                aside={
                    <IconButton label="New message" onClick={() => openOverlay('new-dm')}>
                        +
                    </IconButton>
                }
            >
                direct
            </SectionHead>
            {dms.map((dm) => {
                const title = dmTitle(dm, me.id);
                const other =
                    dm.kind === 'dm' ? dm.participants.find((p) => p.userId !== me.id) : undefined;
                const active = dm.id === channelId;
                const unread = !active && isDmUnread(dm);
                return (
                    <div key={dm.id} className="group relative flex animate-slide-in items-center">
                        <Link
                            to="/dm/$channelId"
                            params={{ channelId: dm.id }}
                            className={cn(rowClass, 'min-w-0 flex-1', active && activeRowClass)}
                        >
                            {other ? (
                                <PresenceGlyph userId={other.userId} />
                            ) : (
                                <span className="w-[1ch] text-accent">&amp;</span>
                            )}
                            <span className={cn('truncate', unread && 'font-bold text-fg')}>
                                {title}
                            </span>
                            {calls[dm.id]?.length ? (
                                <span className="ml-auto text-ok" aria-label="call in progress">
                                    ☏
                                </span>
                            ) : (
                                unread && (
                                    <span
                                        className="ml-auto text-accent group-hover:invisible"
                                        aria-label="unread"
                                    >
                                        •
                                    </span>
                                )
                            )}
                        </Link>
                        <IconButton
                            label={`Close ${title}`}
                            onClick={() => void close(dm.id)}
                            className="absolute right-[1ch] opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                        >
                            ×
                        </IconButton>
                    </div>
                );
            })}
            {!dms.length && (
                <button
                    type="button"
                    onClick={() => openOverlay('new-dm')}
                    className={cn(rowClass, 'w-full')}
                >
                    <span className="w-[1ch] text-accent">+</span>message someone
                </button>
            )}
        </>
    );
}
