import { useRef, useState } from 'react';
import { useRouter } from '@tanstack/react-router';
import { type Participant } from '@petal/protocol';
import { ActionSheet, Avatar, cn, Icon, nameColor, RowMore, Sheet, type Action } from '@petal/ui';
import { strings } from '@petal/strings';
import { voice } from '#app/voice/store';
import { VolumeControls } from '#app/features/voice/VolumeControls';
import { ModerationMenu, useModerationActions } from '#app/features/voice/ModerationMenu';
import { useSpeaking } from '#app/features/voice/useSpeaking';
import { useServices } from '#app/lib/services';
import { useLongPress } from '#app/lib/longPress';
import { Content } from '#app/lib/rich';
import { openDm } from '#app/features/dms/openDm';
import { rowFocus } from '#app/lib/roving';
import { ProfileCard, type Person } from '#app/features/profile/UserName';

const s = strings.nav;
const sm = strings.voice.moderation;
const tile = strings.voice.tile;

export function VoiceParticipant({
    serverId,
    channelId,
    participant: p,
    person,
    isMe,
    phone,
}: {
    serverId: string;
    channelId: string;
    participant: Participant;
    person: Person | null;
    isMe: boolean;
    phone: boolean;
}) {
    const services = useServices();
    const router = useRouter();
    const row = useRef<HTMLDivElement>(null);
    useSpeaking(row, p.userId, { muted: p.muted, self: isMe });
    const local = voice.use();
    // Your own row, when the call is on another client of yours.
    const elsewhere = isMe && !(local.channelId === channelId && local.status !== 'idle');
    const name = person?.name ?? null;
    const moderation = useModerationActions(serverId, channelId, p);
    const [sheet, setSheet] = useState(false);
    const [profile, setProfile] = useState(false);
    const press = useLongPress(phone && person && !isMe ? () => setSheet(true) : undefined);
    const groups: Action[][] = person
        ? [
              [
                  {
                      key: 'profile',
                      icon: '@',
                      label: sm.viewProfile,
                      onSelect: () => setProfile(true),
                  },
                  {
                      key: 'message',
                      icon: '✉',
                      label: strings.servers.members.sendMessage,
                      onSelect: () => void openDm(services, router, [p.userId]),
                  },
              ],
              ...moderation,
          ]
        : [];
    return (
        <div
            ref={row}
            {...press}
            data-row={phone ? undefined : ''}
            tabIndex={phone ? undefined : -1}
            aria-label={phone ? undefined : (name ?? s.channel.someone)}
            className={cn(
                'petal-voice-row group flex animate-slide-in items-center gap-[1ch] py-[calc(var(--row-pad)/2)] pr-[1ch] pl-[3ch] text-dim outline-none',
                rowFocus,
                elsewhere && 'opacity-50',
                phone && 'select-none [-webkit-touch-callout:none] hover:bg-bg-2 active:bg-select',
            )}
        >
            <Avatar
                name={name ?? s.channel.someone}
                src={services.api.assetUrl(person?.image ?? null)}
                size={phone ? 24 : 16}
                className="ring-ok ring-offset-1 ring-offset-bg transition-shadow duration-200 group-data-[speaking]:ring-2"
            />
            <span
                className={cn(
                    'min-w-0 flex-1 truncate',
                    name && 'petal-content',
                    nameColor(p.userId, isMe),
                )}
            >
                {name ?? s.channel.someone}
            </span>
            {p.serverMuted || p.serverDeafened ? (
                <Icon
                    boxed
                    name={p.serverDeafened ? 'headphones' : 'mic'}
                    off
                    label={p.serverDeafened ? sm.serverDeafened : sm.serverMuted}
                    className="text-warn"
                />
            ) : (
                (p.deafened || p.muted) && (
                    <Icon
                        name={p.deafened ? 'headphones' : 'mic'}
                        off
                        label={p.deafened ? tile.deafened : tile.muted}
                        className="text-err"
                    />
                )
            )}
            {p.camera && <Icon name="camera" label={strings.voice.bar.camera} />}
            {p.screen && <Icon name="screen" label={tile.screen} />}
            {!phone && (
                <ModerationMenu
                    serverId={serverId}
                    channelId={channelId}
                    participant={p}
                    name={name ?? s.channel.someone}
                    className="petal-reveal opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100"
                />
            )}
            {phone && person && !isMe && (
                <RowMore
                    label={strings.servers.members.actionsFor(person.name)}
                    onOpen={() => setSheet(true)}
                />
            )}
            {person && sheet && (
                <ActionSheet
                    open
                    onOpenChange={setSheet}
                    title={<Content>{person.name}</Content>}
                    groups={groups}
                >
                    <VolumeControls userId={p.userId} channelId={channelId} name={person.name} />
                </ActionSheet>
            )}
            {person && (
                <Sheet
                    open={profile}
                    onOpenChange={setProfile}
                    title={<Content>{person.name}</Content>}
                >
                    <div className="px-[2ch] pb-2">
                        <ProfileCard person={person} />
                    </div>
                </Sheet>
            )}
        </div>
    );
}
