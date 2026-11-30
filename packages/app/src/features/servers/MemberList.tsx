import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { can, outranks, type Member, type MemberRole } from '@petal/protocol';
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
import { membersQuery } from '#app/lib/queries';
import { useServices } from '#app/lib/services';
import { flash } from '#app/lib/status';
import { openDm } from '#app/features/dms/openDm';
import { PresenceGlyph } from '#app/features/dms/PresenceGlyph';
import { useMe } from '#app/features/shell/useMe';
import { ResizablePanel } from '#app/features/shell/ResizablePanel';
import { rowClass } from '#app/features/nav/NavPane';
import { InviteDialog } from './dialogs/InviteDialog';
import { NicknameDialog } from './dialogs/NicknameDialog';
import { useServer } from './useServer';
import { PeopleProvider, UserName } from '#app/features/profile/UserName';

const s = strings.servers.members;

const groups: MemberRole[] = ['owner', 'admin', 'member'];

export function MemberList() {
    const services = useServices();
    const { api } = services;
    const router = useRouter();
    const online = presence.use();
    const { server, role } = useServer();
    const me = useMe();
    const { data: members = [] } = useQuery(membersQuery(api, server.id));
    const [renaming, setRenaming] = useState<Member | null>(null);
    const [inviting, setInviting] = useState(false);

    const act = async (fn: () => Promise<unknown>) => {
        try {
            await fn();
        } catch (err) {
            flash(errorMessage(err), 'error');
        }
    };

    const actions = (member: Member) => {
        if (member.userId === me.id) return null;
        const items = [];
        if (can(role, 'member:nickname') && outranks(role, member.role)) {
            items.push(
                <MenuItem key="nickname" icon="✎" onSelect={() => setRenaming(member)}>
                    {s.changeNickname}
                </MenuItem>,
            );
        }
        if (can(role, 'member:role') && member.role !== 'owner') {
            const next = member.role === 'admin' ? 'member' : 'admin';
            items.push(
                <MenuItem
                    key="role"
                    icon={next === 'admin' ? '↑' : '↓'}
                    onSelect={() =>
                        void act(() =>
                            api.patch(`/api/servers/${server.id}/members/${member.userId}`, {
                                role: next,
                            }),
                        )
                    }
                >
                    {next === 'admin' ? s.makeAdmin : s.removeAdmin}
                </MenuItem>,
            );
        }
        if (can(role, 'member:kick') && outranks(role, member.role)) {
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
        const message = (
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
                    {items.length > 0 && <MenuSeparator />}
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
                className="petal-sidebar border-l border-line"
                bodyClassName="petal-sidebar-body overflow-y-auto py-2"
            >
                {can(role, 'invite:create') && (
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
                {groups.map((groupRole) => {
                    const list = members
                        .filter((m) => m.role === groupRole)
                        .sort(
                            (a, b) =>
                                Number(presenceOf(online, a.userId).status === 'offline') -
                                Number(presenceOf(online, b.userId).status === 'offline'),
                        );
                    if (!list.length) return null;
                    return (
                        <section key={groupRole} className="mb-3">
                            <h3 className="petal-section-head px-[1ch] text-dim">
                                <span className="tui-only">── </span>
                                {s.groups[groupRole]} {list.length}
                            </h3>
                            {list.map((member) => {
                                const isMe = member.userId === me.id;
                                const away = presenceOf(online, member.userId);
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
                                                className={nameColor(member.userId, isMe)}
                                                title={`@${member.username}`}
                                            >
                                                {member.nickname ?? member.name}
                                            </UserName>
                                        </span>
                                        {isMe && <span className="text-dim">{s.you}</span>}
                                        {actions(member)}
                                    </div>
                                );
                            })}
                        </section>
                    );
                })}
                {renaming && (
                    <NicknameDialog
                        open
                        onOpenChange={(open) => !open && setRenaming(null)}
                        serverId={server.id}
                        member={renaming}
                        self={false}
                    />
                )}
                <InviteDialog open={inviting} onOpenChange={setInviting} serverId={server.id} />
            </ResizablePanel>
        </PeopleProvider>
    );
}
