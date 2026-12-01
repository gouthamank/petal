import { Link, useParams, useRouter } from '@tanstack/react-router';
import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { dmTitle } from '@petal/protocol';
import { strings } from '@petal/strings';
import { cn, IconButton } from '@petal/ui';
import { dmsQuery, isDmUnread, removeDm } from '#app/lib/dms';
import { errorMessage } from '#app/lib/errors';
import { openOverlay } from '#app/lib/overlays';
import { useServices } from '#app/lib/services';
import { flash } from '#app/lib/status';
import { participants } from '#app/voice/store';
import { activeRowClass, rowClass, SectionHead } from '#app/features/nav/NavPane';
import { useMe } from '#app/features/shell/useMe';
import { PresenceGlyph } from './PresenceGlyph';

const s = strings.dms.nav;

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
                    <IconButton label={s.newMessage} onClick={() => openOverlay('new-dm')}>
                        +
                    </IconButton>
                }
            >
                {s.title}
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
                            <span
                                className={cn(
                                    'petal-content truncate',
                                    unread && 'font-bold text-fg',
                                )}
                            >
                                {title}
                            </span>
                            {calls[dm.id]?.length ? (
                                <span className="ml-auto text-ok" aria-label={s.inCall}>
                                    ☏
                                </span>
                            ) : (
                                unread && (
                                    <span
                                        className="ml-auto text-accent group-hover:invisible"
                                        aria-label={s.unread}
                                    >
                                        •
                                    </span>
                                )
                            )}
                        </Link>
                        <IconButton
                            label={s.close(title)}
                            onClick={() => void close(dm.id)}
                            className="absolute right-[1ch] petal-reveal opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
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
                    <span className="w-[1ch] text-accent">+</span>
                    {s.empty}
                </button>
            )}
        </>
    );
}
