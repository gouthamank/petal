import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import type { Member } from '@petal/protocol';
import { strings } from '@petal/strings';
import {
    ActionMenu,
    ActionSheet,
    Avatar,
    CloseKey,
    cn,
    Icon,
    IconButton,
    nameColor,
    type Action,
} from '@petal/ui';
import { useEscape } from '#app/features/shell/useEscape';
import { presence, presenceOf } from '#app/lib/presence';
import { errorMessage } from '#app/lib/errors';
import { memberRoles, rolesHighestFirst } from '#app/lib/permissions';
import { membersQuery } from '#app/lib/queries';
import { useServices } from '#app/lib/services';
import { flash } from '#app/lib/status';
import { openDm } from '#app/features/dms/openDm';
import { PresenceGlyph } from '#app/features/dms/PresenceGlyph';
import { useMe } from '#app/features/shell/useMe';
import { closeSidePanel, toggleSidePanel } from '#app/lib/panels';
import { ResizablePanel } from '#app/features/shell/ResizablePanel';
import { InviteDialog } from './dialogs/InviteDialog';
import { MemberRolesDialog } from './dialogs/MemberRolesDialog';
import { usePermissions } from './useServer';
import { PeopleProvider, UserName } from '#app/features/profile/UserName';
import { PersonCard } from '#app/features/profile/PersonCard';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { Content } from '#app/lib/rich';
import { rowFocus, useRovingList } from '#app/lib/roving';
import { participants } from '#app/voice/store';

const s = strings.servers.members;

export function MemberList() {
    const services = useServices();
    const { api } = services;
    const router = useRouter();
    const online = presence.use();
    const perms = usePermissions();
    const { detail } = perms;
    const { server } = detail;
    const me = useMe();
    useEscape(closeSidePanel);
    const { data: members = [] } = useQuery(membersQuery(api, server.id));
    const [assigning, setAssigning] = useState<Member | null>(null);
    const [inviting, setInviting] = useState(false);
    const [viewing, setViewing] = useState<Member | null>(null);
    const phone = useMediaQuery(PHONE);
    const calls = participants.use();

    const act = async (fn: () => Promise<unknown>) => {
        try {
            await fn();
        } catch (err) {
            flash(errorMessage(err), 'error');
        }
    };

    const hoisted = rolesHighestFirst(detail.roles).filter((r) => r.hoist && !r.everyone);
    const byPresence = (a: Member, b: Member) =>
        Number(presenceOf(online, a.userId).status === 'offline') -
        Number(presenceOf(online, b.userId).status === 'offline');
    const groups = [
        ...hoisted.map((r) => ({
            key: r.id,
            title: <span className="petal-content">{r.name}</span>,
            list: members.filter((m) => hoisted.find((h) => m.roleIds.includes(h.id)) === r),
        })),
        {
            key: '',
            title: s.everyone,
            list: members.filter((m) => !hoisted.some((h) => m.roleIds.includes(h.id))),
        },
    ];
    const colorOf = (m: Member) => memberRoles(detail, m).find((r) => r.color)?.color ?? undefined;

    const actionsFor = (member: Member): Action[][] => {
        const self = member.userId === me.id;
        const outranks = perms.outranks(member);
        const manage: Action[] = [];
        if (perms.can('manageRoles') && (self || outranks)) {
            manage.push({
                key: 'roles',
                icon: '◆',
                label: s.roles,
                onSelect: () => setAssigning(member),
            });
        }
        if (!self && perms.can('kickMembers') && outranks) {
            manage.push({
                key: 'kick',
                icon: <Icon name="cross" />,
                tone: 'danger',
                label: s.kick,
                onSelect: () =>
                    void act(() =>
                        api.delete(`/api/servers/${server.id}/members/${member.userId}`),
                    ),
            });
        }
        const message: Action[] = self
            ? []
            : [
                  {
                      key: 'message',
                      icon: '✉',
                      label: s.sendMessage,
                      onSelect: () => void openDm(services, router, [member.userId]),
                  },
              ];
        return [message, manage].filter((g) => g.length > 0);
    };

    const menu = (member: Member) => {
        const groups = actionsFor(member);
        if (!groups.length) return null;
        return (
            <ActionMenu
                title={<Content>{member.name}</Content>}
                groups={groups}
                trigger={
                    <IconButton
                        label={s.actionsFor(member.name)}
                        tabIndex={-1}
                        className="petal-reveal opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100"
                    >
                        ⋯
                    </IconButton>
                }
            />
        );
    };

    const inCall = (userId: string) =>
        detail.channels.find(
            (c) => c.type === 'voice' && calls[c.id]?.some((p) => p.userId === userId),
        );

    const canInvite = perms.can('createInvites');
    const list = useRovingList<HTMLDivElement>();
    const shown = groups
        .map((g) => ({ ...g, list: g.list.sort(byPresence) }))
        .filter((g) => g.list.length > 0);

    return (
        <PeopleProvider people={members}>
            <ResizablePanel
                id="members"
                side="right"
                label={s.title}
                defaultWidth="28ch"
                min={180}
                max={420}
                onClose={toggleSidePanel}
                subtitle={
                    <>
                        <Content>{server.name}</Content> · {members.length}
                    </>
                }
                className="petal-sidebar border-l border-line"
                headerClassName="!px-[1ch]"
                header={
                    <>
                        <span className="min-w-0 flex-1 truncate font-bold">
                            {s.title} <span className="font-normal text-dim">{members.length}</span>
                        </span>
                        {canInvite && (
                            <button
                                type="button"
                                onClick={() => setInviting(true)}
                                aria-label={s.invite}
                                className="shrink-0 rounded-[3px] px-[0.5ch] text-accent outline-none hover:bg-bg-2 focus-visible:bg-select"
                            >
                                <span aria-hidden>+ </span>
                                {s.inviteShort}
                            </button>
                        )}
                        <IconButton
                            label={strings.shell.panel.close(s.title)}
                            onClick={closeSidePanel}
                            className="-mr-[0.5ch]"
                        >
                            <CloseKey>{strings.common.keys.esc}</CloseKey>
                        </IconButton>
                    </>
                }
                bodyClassName="petal-sidebar-body overflow-y-auto py-2"
            >
                {phone && canInvite && (
                    <button
                        type="button"
                        onClick={() => setInviting(true)}
                        className="mx-[2ch] mt-1 mb-3 flex min-h-[48px] w-[calc(100%-4ch)] items-center gap-[1ch] rounded-box border border-dashed border-line px-[1.5ch] text-accent outline-none hover:bg-bg-2 focus-visible:border-accent"
                    >
                        <span aria-hidden className="w-[1ch] text-accent">
                            +
                        </span>
                        {s.invite}
                    </button>
                )}
                <div ref={list.ref} onFocus={list.onFocus} onKeyDown={list.onKeyDown}>
                    {shown.map((group) => {
                        const list = group.list;
                        return (
                            <section key={group.key} className="mb-3">
                                {(phone || shown.length > 1) && (
                                    <h2
                                        className={cn(
                                            'petal-section-head text-dim',
                                            phone ? 'mb-1 px-[2ch]' : 'px-[1ch]',
                                        )}
                                    >
                                        <span className="tui-only">── </span>
                                        {group.title} {list.length}
                                    </h2>
                                )}
                                {list.map((member) => {
                                    const isMe = member.userId === me.id;
                                    const away = presenceOf(online, member.userId);
                                    const color = colorOf(member);
                                    if (phone) {
                                        return (
                                            <button
                                                key={member.userId}
                                                type="button"
                                                onClick={() => setViewing(member)}
                                                className={cn(
                                                    'flex min-h-[52px] w-full animate-slide-in items-center gap-[1.5ch] px-[2ch] py-1 text-left outline-none hover:bg-bg-2 active:bg-select focus-visible:bg-select',
                                                    away.status === 'offline' && 'opacity-55',
                                                )}
                                            >
                                                <span className="relative shrink-0">
                                                    <Avatar
                                                        name={member.name}
                                                        src={api.assetUrl(member.image)}
                                                        size={32}
                                                    />
                                                    <PresenceGlyph
                                                        userId={member.userId}
                                                        className="absolute -right-1 -bottom-1 rounded-full bg-bg text-[0.75em] leading-none"
                                                    />
                                                </span>
                                                <span className="min-w-0 flex-1 leading-tight">
                                                    <span
                                                        className={cn(
                                                            'petal-content block truncate',
                                                            !color &&
                                                                nameColor(member.userId, isMe),
                                                        )}
                                                        style={color ? { color } : undefined}
                                                    >
                                                        {member.name}
                                                    </span>
                                                    <span className="petal-content block truncate text-[0.9em] text-dim">
                                                        {away.text ?? `@${member.username}`}
                                                    </span>
                                                </span>
                                                {member.userId === server.ownerId && (
                                                    <span
                                                        role="img"
                                                        aria-label={s.owner}
                                                        className="text-warn"
                                                    >
                                                        ♔
                                                    </span>
                                                )}
                                                {isMe && <span className="text-dim">{s.you}</span>}
                                            </button>
                                        );
                                    }
                                    return (
                                        <div
                                            key={member.userId}
                                            data-row=""
                                            tabIndex={-1}
                                            aria-label={member.name}
                                            className={cn(
                                                'group flex animate-slide-in items-center gap-[1ch] px-[1ch] outline-none hover:bg-bg-2',
                                                rowFocus,
                                            )}
                                            title={away.text ?? undefined}
                                        >
                                            <PresenceGlyph userId={member.userId} />
                                            <Avatar
                                                name={member.name}
                                                src={api.assetUrl(member.image)}
                                                size={16}
                                            />
                                            <span className="min-w-0 flex-1 truncate">
                                                <UserName
                                                    userId={member.userId}
                                                    className={
                                                        color
                                                            ? undefined
                                                            : nameColor(member.userId, isMe)
                                                    }
                                                    style={color ? { color } : undefined}
                                                    title={`@${member.username}`}
                                                >
                                                    {member.name}
                                                </UserName>
                                            </span>
                                            {member.userId === server.ownerId && (
                                                <span
                                                    role="img"
                                                    aria-label={s.owner}
                                                    title={s.owner}
                                                    className="text-warn"
                                                >
                                                    ♔
                                                </span>
                                            )}
                                            {isMe && <span className="text-dim">{s.you}</span>}
                                            {menu(member)}
                                        </div>
                                    );
                                })}
                            </section>
                        );
                    })}
                </div>
                {viewing && (
                    <ActionSheet
                        open
                        onOpenChange={(open) => !open && setViewing(null)}
                        title={
                            <PersonCard
                                person={viewing}
                                isMe={viewing.userId === me.id}
                                color={colorOf(viewing)}
                                inCall={
                                    inCall(viewing.userId) && (
                                        <>
                                            ♪ <Content>{inCall(viewing.userId)!.name}</Content>
                                        </>
                                    )
                                }
                            />
                        }
                        groups={actionsFor(viewing)}
                    >
                        <RoleChips
                            roles={memberRoles(detail, viewing).filter((r) => !r.everyone)}
                        />
                    </ActionSheet>
                )}
                {assigning && (
                    <MemberRolesDialog
                        open
                        onOpenChange={(open) => !open && setAssigning(null)}
                        member={assigning}
                    />
                )}
                <InviteDialog open={inviting} onOpenChange={setInviting} serverId={server.id} />
            </ResizablePanel>
        </PeopleProvider>
    );
}

function RoleChips({
    roles,
}: {
    roles: Array<{ id: string; name: string; color: string | null }>;
}) {
    if (!roles.length) return null;
    return (
        <div className="flex flex-wrap gap-[1ch] border-b border-line px-[2ch] pb-3">
            {roles.map((r) => (
                <span
                    key={r.id}
                    className="inline-flex items-center gap-[0.75ch] rounded-full border border-line px-[1ch] text-[0.9em]"
                >
                    <span
                        aria-hidden
                        className="size-2 rounded-full bg-dim"
                        style={r.color ? { background: r.color } : undefined}
                    />
                    <span className="petal-content">{r.name}</span>
                </span>
            ))}
        </div>
    );
}
