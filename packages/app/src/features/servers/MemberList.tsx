import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import type { Member } from '@petal/protocol';
import { strings } from '@petal/strings';
import {
    Avatar,
    cn,
    IconButton,
    Menu,
    MenuContent,
    MenuItem,
    MenuSeparator,
    MenuTrigger,
    nameColor,
} from '@petal/ui';
import { presence, presenceOf } from '#app/lib/presence';
import { errorMessage } from '#app/lib/errors';
import { memberRoles, rolesHighestFirst } from '#app/lib/permissions';
import { membersQuery } from '#app/lib/queries';
import { useServices } from '#app/lib/services';
import { flash } from '#app/lib/status';
import { openDm } from '#app/features/dms/openDm';
import { PresenceGlyph } from '#app/features/dms/PresenceGlyph';
import { useMe } from '#app/features/shell/useMe';
import { toggleSidePanel } from '#app/lib/panels';
import { ResizablePanel } from '#app/features/shell/ResizablePanel';
import { rowClass } from '#app/features/nav/NavPane';
import { InviteDialog } from './dialogs/InviteDialog';
import { MemberRolesDialog } from './dialogs/MemberRolesDialog';
import { usePermissions } from './useServer';
import { PeopleProvider, UserName } from '#app/features/profile/UserName';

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
    const { data: members = [] } = useQuery(membersQuery(api, server.id));
    const [assigning, setAssigning] = useState<Member | null>(null);
    const [inviting, setInviting] = useState(false);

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

    const actions = (member: Member) => {
        const self = member.userId === me.id;
        const outranks = perms.outranks(member);
        const items = [];
        if (perms.can('manageRoles') && (self || outranks)) {
            items.push(
                <MenuItem key="roles" icon="◆" onSelect={() => setAssigning(member)}>
                    {s.roles}
                </MenuItem>,
            );
        }
        if (!self && perms.can('kickMembers') && outranks) {
            items.push(
                <MenuItem
                    key="kick"
                    tone="danger"
                    icon="✗"
                    onSelect={() =>
                        void act(() =>
                            api.delete(`/api/servers/${server.id}/members/${member.userId}`),
                        )
                    }
                >
                    {s.kick}
                </MenuItem>,
            );
        }
        if (self && !items.length) return null;
        const message = !self && (
            <MenuItem
                key="message"
                icon="✉"
                onSelect={() => void openDm(services, router, [member.userId])}
            >
                {s.sendMessage}
            </MenuItem>
        );
        return (
            <Menu>
                <MenuTrigger asChild>
                    <IconButton
                        label={s.actionsFor(member.name)}
                        className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100"
                    >
                        ⋯
                    </IconButton>
                </MenuTrigger>
                <MenuContent align="end">
                    {message}
                    {message && items.length > 0 && <MenuSeparator />}
                    {items}
                </MenuContent>
            </Menu>
        );
    };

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
                className="petal-sidebar border-l border-line"
                bodyClassName="petal-sidebar-body overflow-y-auto py-2"
            >
                {perms.can('createInvites') && (
                    <button
                        type="button"
                        onClick={() => setInviting(true)}
                        className={cn(rowClass, 'mb-2 w-full')}
                    >
                        <span aria-hidden className="w-[1ch] text-accent">
                            +
                        </span>
                        {s.invite}
                    </button>
                )}
                {groups.map((group) => {
                    const list = group.list.sort(byPresence);
                    if (!list.length) return null;
                    return (
                        <section key={group.key} className="mb-3">
                            <h3 className="petal-section-head px-[1ch] text-dim">
                                <span className="tui-only">── </span>
                                {group.title} {list.length}
                            </h3>
                            {list.map((member) => {
                                const isMe = member.userId === me.id;
                                const away = presenceOf(online, member.userId);
                                const color = colorOf(member);
                                return (
                                    <div
                                        key={member.userId}
                                        className={cn(
                                            'group flex animate-slide-in items-center gap-[1ch] px-[1ch] hover:bg-bg-2',
                                            away.status === 'offline' && 'opacity-60',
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
                                        {actions(member)}
                                    </div>
                                );
                            })}
                        </section>
                    );
                })}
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
