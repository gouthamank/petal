import type { Participant } from '@petal/protocol';
import { strings } from '@petal/strings';
import { Avatar, cn, Icon, nameColor } from '@petal/ui';
import { useServices } from '#app/lib/services';
import { useRealtime } from '#app/lib/realtime';
import { Content, rich } from '#app/lib/rich';
import type { ChatTarget } from '#app/lib/target';
import { joinVoice } from '#app/voice/controller';
import { voice } from '#app/voice/store';
import { useMe } from '#app/features/shell/useMe';

const s = strings.voice.stage;

export function PhonePrejoin({
    target,
    here,
    name,
}: {
    target: ChatTarget;
    here: Participant[];
    name(userId: string): string;
}) {
    const { api } = useServices();
    const { socket } = useRealtime();
    const me = useMe();
    const v = voice.use();
    const image = (userId: string) =>
        target.members.find((m) => m.userId === userId)?.image ?? null;
    const elsewhere = here.some((p) => p.userId === me.id);
    return (
        <div className="flex min-h-0 flex-1 animate-rise flex-col gap-3 p-[2ch]">
            <section className="rounded-box border border-line p-[1.5ch]">
                <h2 className="mb-2 text-[0.9em] text-dim">{here.length ? s.here : s.empty}</h2>
                {here.length > 0 && (
                    <ul className="flex flex-wrap gap-[2ch]">
                        {here.map((p) => (
                            <li key={p.userId} className="flex w-[8ch] flex-col items-center gap-1">
                                <Avatar
                                    name={name(p.userId)}
                                    src={api.assetUrl(image(p.userId))}
                                    size={44}
                                    className={cn(
                                        !image(p.userId) && nameColor(p.userId, p.userId === me.id),
                                    )}
                                />
                                <span className="petal-content w-full truncate text-center text-[0.9em]">
                                    {name(p.userId)}
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
            <div className="flex-1" />
            {elsewhere && <p className="text-center text-dim">{s.elsewhere}</p>}
            {v.status === 'error' && v.error && (
                <p className="text-err">
                    <Icon name="cross" /> {v.error}
                </p>
            )}
            <button
                type="button"
                disabled={!socket || v.status === 'joining'}
                onClick={() => socket && void joinVoice(socket, target.channelId, target.serverId)}
                className="min-h-[52px] rounded-box bg-accent font-bold text-accent-ink outline-none hover:brightness-110 focus-visible:ring-2 focus-visible:ring-fg disabled:opacity-60"
            >
                {v.status === 'joining'
                    ? s.joining
                    : elsewhere
                      ? s.moveHere
                      : rich(s.join, {
                            channel: (
                                <>
                                    <span aria-hidden>♪ </span>
                                    <Content>{target.name}</Content>
                                </>
                            ),
                        })}
            </button>
        </div>
    );
}
