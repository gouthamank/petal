import { useSuspenseQuery } from '@tanstack/react-query';
import { useNavigate, useParams } from '@tanstack/react-router';
import { strings } from '@petal/strings';
import { Avatar, cn, Icon, IconButton, Tooltip } from '@petal/ui';
import { dmsQuery } from '#app/lib/dms';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { useServices } from '#app/lib/services';
import { participants, voice } from '#app/voice/store';
import { inspectorOpen } from '#app/voice/ui';
import { useMe } from '#app/features/shell/useMe';
import { PhoneBack } from '#app/features/shell/PhoneBack';
import { Elapsed } from '#app/features/voice/Elapsed';
import { Inspector } from '#app/features/voice/Inspector';
import { VoiceStage } from '#app/features/voice/VoiceStage';
import { PeopleProvider, UserName } from '#app/features/profile/UserName';
import { PresenceGlyph } from './PresenceGlyph';
import { dmTarget } from './dmTarget';

const s = strings.dms.page;

// A DM's call has its own page, so the conversation stays a conversation.
export function DmCallPage() {
    const { api } = useServices();
    const me = useMe();
    const { channelId } = useParams({ from: '/app/dm/$channelId/call' });
    const navigate = useNavigate();
    const dm = useSuspenseQuery(dmsQuery(api)).data.find((d) => d.id === channelId);
    const v = voice.use();
    const here = participants.use()[channelId] ?? [];
    const inspecting = inspectorOpen.use();
    const phone = useMediaQuery(PHONE);

    if (!dm) return <div className="m-auto text-dim">{s.closed}</div>;

    const target = dmTarget(dm, me.id);
    const other = dm.kind === 'dm' ? dm.participants.find((p) => p.userId !== me.id) : undefined;
    const inCall = v.channelId === dm.id && v.status !== 'idle' && v.status !== 'error';
    const openChat = () => void navigate({ to: '/dm/$channelId', params: { channelId: dm.id } });
    const place = dm.kind === 'dm' ? strings.voice.call.direct : strings.voice.call.group;

    return (
        <PeopleProvider people={dm.participants}>
            <main className="flex min-h-0 flex-1">
                <div className="flex min-w-0 flex-1 flex-col">
                    <header
                        className={cn(
                            'flex shrink-0 items-center gap-[1ch] overflow-hidden border-b border-line px-[2ch] whitespace-nowrap',
                            phone ? 'min-h-[52px]' : 'py-1.5',
                        )}
                    >
                        <PhoneBack to={target.name} onBack={openChat} />
                        {phone && other && (
                            <span className="relative shrink-0">
                                <Avatar
                                    name={other.name}
                                    src={api.assetUrl(other.image)}
                                    size={32}
                                />
                                <PresenceGlyph
                                    userId={other.userId}
                                    className="absolute -right-1 -bottom-1 rounded-full bg-bg text-[0.75em] leading-none"
                                />
                            </span>
                        )}
                        <div
                            className={cn(
                                'min-w-0 flex-1',
                                phone ? 'leading-tight' : 'flex items-baseline gap-[1ch]',
                            )}
                        >
                            <h1 className="truncate font-bold">
                                {!phone && <Icon name="call" className="mr-[1ch] text-accent" />}
                                {other ? (
                                    <UserName userId={other.userId}>{target.name}</UserName>
                                ) : (
                                    <span className="petal-content">{target.name}</span>
                                )}
                            </h1>
                            <span
                                className={cn('truncate text-dim', phone && 'block text-[0.85em]')}
                            >
                                {inCall && v.since ? (
                                    <>
                                        {phone && <Icon name="call" />} <Elapsed since={v.since} />{' '}
                                        · {place}
                                    </>
                                ) : here.length ? (
                                    <span className="text-ok">{s.callInProgress}</span>
                                ) : (
                                    place
                                )}
                            </span>
                        </div>
                        <Tooltip content={s.openChat}>
                            <IconButton
                                label={s.openChat}
                                onClick={openChat}
                                className={cn('shrink-0', phone && '-mr-[1ch] h-[44px] w-[44px]')}
                            >
                                <Icon name="message" large />
                            </IconButton>
                        </Tooltip>
                    </header>
                    <div className="flex min-h-0 flex-1 animate-view-in flex-col">
                        <VoiceStage target={target} />
                    </div>
                </div>
                {inspecting && !phone && inCall && <Inspector />}
            </main>
        </PeopleProvider>
    );
}
