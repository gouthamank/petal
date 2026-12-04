import { useEffect, useState } from 'react';
import { useNavigate, useParams } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { closestCenter, DndContext } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { type Channel, type ChannelType } from '@petal/protocol';
import { ActionMenu, ActionSheet, Avatar, cn, IconButton } from '@petal/ui';
import { strings } from '@petal/strings';
import { joinVoice } from '#app/voice/controller';
import { participants, voice } from '#app/voice/store';
import { useRealtime } from '#app/lib/realtime';
import { membersQuery } from '#app/lib/queries';
import { can } from '#app/lib/permissions';
import { isUnread, readsQuery } from '#app/lib/reads';
import { useServices } from '#app/lib/services';
import { EditChannelDialog } from '#app/features/servers/dialogs/EditChannelDialog';
import { usePermissions } from '#app/features/servers/useServer';
import { useChannelMenu } from '#app/features/servers/useChannelMenu';
import { reorderingServer, useServerMenu } from './useServerMenu';
import { RootBack } from '#app/features/shell/PhoneBack';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { useMe } from '#app/features/shell/useMe';
import { sidePanel } from '#app/lib/panels';
import { SectionHead } from './NavPane';
import { ChannelRow } from './ChannelRow';
import { useChannelDrag } from './useChannelDrag';
import { useRovingList } from '#app/lib/roving';
import { VoiceParticipant } from './VoiceParticipant';

const s = strings.nav;
const touchIcon = '-mr-[1ch] h-[44px] w-[44px]';

export function ServerNav() {
    const { api } = useServices();
    const perms = usePermissions();
    const { server, channels } = perms.detail;
    const me = useMe();
    const reads = useQuery(readsQuery(api, server.id)).data;
    const voiceHere = participants.use();
    const { socket } = useRealtime();
    const members = useQuery(membersQuery(api, server.id)).data;
    const memberById = new Map((members ?? []).map((m) => [m.userId, m]));
    const { channelId: activeId } = useParams({ strict: false });
    const [editing, setEditing] = useState<Channel | null>(null);
    const phone = useMediaQuery(PHONE);
    const manage = perms.can('manageChannels');
    const reorderFor = reorderingServer.use();
    // Kept in a store, not state: the screen can be rebuilt while it opens and must stay in the mode.
    const reordering = manage && reorderFor === server.id;
    const setReordering = (on: boolean) => reorderingServer.set(on ? server.id : null);
    // Dragging would fight scrolling on a touch screen; phones drag by a handle in reorder mode instead.
    const sortable = manage && (!phone || reordering);
    const [sheetFor, setSheetFor] = useState<Channel | null>(null);

    const { sensors, onDragEnd } = useChannelDrag(server.id, channels);
    const list = useRovingList<HTMLDivElement>();

    const menu = useServerMenu({ onReorder: () => setReordering(true) });

    const serverMenu = (
        <ActionMenu
            title={menu.title}
            groups={menu.groups}
            trigger={
                <IconButton label={s.server.menu} className={cn(phone && touchIcon)}>
                    ⋯
                </IconButton>
            }
        />
    );

    const joinIfEmpty = (channelId: string) => {
        const current = voice.get();
        const inThisCall = current.channelId === channelId && current.status !== 'idle';
        if (!socket || inThisCall || (voiceHere[channelId] ?? []).length) return;
        void joinVoice(socket, channelId, server.id);
    };

    const section = (type: ChannelType) => {
        const list = channels.filter((c) => c.type === type);
        const items = list.map((channel) => (
            <ChannelRow
                key={channel.id}
                channel={channel}
                unread={
                    channel.id !== activeId &&
                    isUnread(reads?.find((r) => r.channelId === channel.id))
                }
                mentions={
                    channel.id === activeId
                        ? 0
                        : (reads?.find((r) => r.channelId === channel.id)?.mentionCount ?? 0)
                }
                sortable={sortable}
                handle={reordering}
                editable={!phone && can(perms.channel(channel.id), 'manageChannels')}
                onEdit={() => setEditing(channel)}
                onLongPress={phone && !reordering ? () => setSheetFor(channel) : undefined}
                onOpen={
                    channel.type === 'voice' && !phone ? () => joinIfEmpty(channel.id) : undefined
                }
            >
                {channel.type === 'voice' &&
                    !reordering &&
                    (voiceHere[channel.id] ?? []).map((p) => {
                        const member = memberById.get(p.userId);
                        return (
                            <VoiceParticipant
                                key={p.userId}
                                serverId={server.id}
                                channelId={channel.id}
                                participant={p}
                                person={member ?? null}
                                isMe={p.userId === me.id}
                                phone={phone}
                            />
                        );
                    })}
            </ChannelRow>
        ));
        return (
            <>
                <SectionHead
                    aside={
                        manage &&
                        !reordering && (
                            <IconButton
                                label={s.server.createOfType[type]}
                                className={cn(phone && touchIcon)}
                                onClick={() => menu.createChannel(type)}
                            >
                                +
                            </IconButton>
                        )
                    }
                >
                    {s.server.sections[type]}
                </SectionHead>
                {sortable ? (
                    <DndContext
                        sensors={sensors}
                        collisionDetection={closestCenter}
                        onDragEnd={(e) => void onDragEnd(e)}
                    >
                        <SortableContext
                            items={list.map((c) => c.id)}
                            strategy={verticalListSortingStrategy}
                        >
                            {items}
                        </SortableContext>
                    </DndContext>
                ) : (
                    items
                )}
            </>
        );
    };

    return (
        <>
            {phone && reordering ? (
                <>
                    <header className="sticky top-0 z-10 flex h-[52px] items-center gap-[1ch] border-b border-line bg-bg px-[2ch]">
                        <h1 className="min-w-0 flex-1 truncate font-bold">{s.reorder.title}</h1>
                        <button
                            type="button"
                            onClick={() => setReordering(false)}
                            className="-mr-[1ch] min-h-[44px] rounded-box px-[1ch] font-bold text-accent outline-none hover:bg-bg-2 focus-visible:bg-select"
                        >
                            {s.reorder.done}
                        </button>
                    </header>
                    <p className="mx-[2ch] mt-3 rounded-box bg-bg-2 px-[1.5ch] py-2 text-[0.9em] text-dim">
                        {s.reorder.hint}
                    </p>
                </>
            ) : phone ? (
                <>
                    <header className="sticky top-0 z-10 flex h-[52px] items-center gap-[1ch] border-b border-line bg-bg px-[2ch]">
                        <RootBack />
                        <Avatar name={server.name} src={api.assetUrl(server.icon)} size={24} />
                        <h1 className="petal-content min-w-0 flex-1 truncate font-bold">
                            {server.name}
                        </h1>
                        {serverMenu}
                    </header>
                    {perms.can('createInvites') && (
                        <button
                            type="button"
                            onClick={menu.invite}
                            className="mx-[2ch] mt-3 flex min-h-[48px] w-[calc(100%-4ch)] items-center gap-[1ch] rounded-box border border-dashed border-line px-[1.5ch] text-left text-accent outline-none hover:bg-bg-2 focus-visible:border-accent"
                        >
                            <span aria-hidden>+</span>
                            {s.server.invite}
                            {members && (
                                <span className="ml-auto text-[0.9em] text-dim">
                                    {s.server.memberCount(members.length)}
                                </span>
                            )}
                        </button>
                    )}
                </>
            ) : null}
            <div ref={list.ref} onFocus={list.onFocus} onKeyDown={list.onKeyDown}>
                {section('text')}
                {section('voice')}
            </div>

            {menu.dialogs}
            {sheetFor && (
                <ChannelSheet
                    channel={sheetFor}
                    onDone={() => setSheetFor(null)}
                    onEditRoles={
                        perms.can('manageRoles') ? () => menu.openSettings('roles') : undefined
                    }
                />
            )}
            {editing && (
                <EditChannelDialog
                    open
                    onOpenChange={(open) => !open && setEditing(null)}
                    channel={editing}
                    onEditRoles={
                        perms.can('manageRoles') ? () => menu.openSettings('roles') : undefined
                    }
                />
            )}
        </>
    );
}

// Stays mounted after its sheet closes, so a dialog opened from it can finish.
function ChannelSheet({
    channel,
    onDone,
    onEditRoles,
}: {
    channel: Channel;
    onDone(): void;
    onEditRoles?(): void;
}) {
    const navigate = useNavigate();
    const [open, setOpen] = useState(true);
    const channelMenu = useChannelMenu(channel, {
        onPage: false,
        onEditRoles,
        onMembers: () => {
            sidePanel.set(true);
            void navigate({
                to: '/servers/$serverId/$channelId',
                params: { serverId: channel.serverId, channelId: channel.id },
            });
        },
    });
    useEffect(() => {
        if (!open && !channelMenu.busy) onDone();
    }, [open, channelMenu.busy, onDone]);
    return (
        <>
            <ActionSheet
                open={open}
                onOpenChange={setOpen}
                title={channelMenu.title}
                groups={channelMenu.groups}
            />
            {channelMenu.dialog}
        </>
    );
}
