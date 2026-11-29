import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { can, outranks, type Member, type MemberRole } from '@petal/protocol';
import { Avatar, IconButton, Menu, MenuContent, MenuItem, MenuTrigger, nameColor } from '@petal/ui';
import { errorMessage } from '../../lib/errors';
import { membersQuery } from '../../lib/queries';
import { useServices } from '../../lib/services';
import { flash } from '../../lib/status';
import { useMe } from '../shell/useMe';
import { NicknameDialog } from './dialogs/NicknameDialog';
import { useServer } from './useServer';

const groups: Array<{ role: MemberRole; label: string }> = [
    { role: 'owner', label: 'owner' },
    { role: 'admin', label: 'admins' },
    { role: 'member', label: 'members' },
];

export function MemberList() {
    const { api } = useServices();
    const { server, role } = useServer();
    const me = useMe();
    const { data: members = [] } = useQuery(membersQuery(api, server.id));
    const [renaming, setRenaming] = useState<Member | null>(null);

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
                    change nickname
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
                    {next === 'admin' ? 'make admin' : 'remove admin'}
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
                    remove from server
                </MenuItem>,
            );
        }
        if (!items.length) return null;
        return (
            <Menu>
                <MenuTrigger asChild>
                    <IconButton
                        label={`Actions for ${member.name}`}
                        className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100"
                    >
                        ⋯
                    </IconButton>
                </MenuTrigger>
                <MenuContent align="end">{items}</MenuContent>
            </Menu>
        );
    };

    return (
        <aside
            aria-label="Members"
            className="hidden w-[28ch] shrink-0 overflow-y-auto border-l border-line py-2 lg:block"
        >
            {groups.map(({ role: groupRole, label }) => {
                const list = members.filter((m) => m.role === groupRole);
                if (!list.length) return null;
                return (
                    <section key={groupRole} className="mb-3">
                        <h3 className="px-[1ch] text-dim">
                            ── {label} {list.length}
                        </h3>
                        {list.map((member) => {
                            const isMe = member.userId === me.id;
                            return (
                                <div
                                    key={member.userId}
                                    className="group flex animate-slide-in items-center gap-[1ch] px-[1ch] hover:bg-bg-2"
                                >
                                    <Avatar
                                        name={member.name}
                                        src={api.assetUrl(member.image)}
                                        size={16}
                                    />
                                    <span
                                        className={`min-w-0 flex-1 truncate ${nameColor(member.userId, isMe)}`}
                                        title={member.nickname ? member.name : undefined}
                                    >
                                        {member.nickname ?? member.name}
                                    </span>
                                    <span className="text-dim">
                                        {isMe ? 'you' : member.role === 'owner' ? '★' : ''}
                                    </span>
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
        </aside>
    );
}
