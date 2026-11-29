import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Crown, MoreHorizontal, Shield, ShieldOff, SquarePen, UserMinus } from 'lucide-react';
import { can, outranks, type Member, type MemberRole } from '@petal/protocol';
import { Avatar, IconButton, Menu, MenuContent, MenuItem, MenuTrigger } from '@petal/ui';
import { errorMessage } from '../../lib/errors';
import { membersQuery } from '../../lib/queries';
import { useServices } from '../../lib/services';
import { toast } from '../../lib/toast';
import { useMe } from '../shell/useMe';
import { NicknameDialog } from './dialogs/NicknameDialog';
import { useServer } from './useServer';

const groups: Array<{ role: MemberRole; label: string }> = [
    { role: 'owner', label: 'Owner' },
    { role: 'admin', label: 'Admins' },
    { role: 'member', label: 'Members' },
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
            toast(errorMessage(err), 'error');
        }
    };

    const actions = (member: Member) => {
        if (member.userId === me.id) return null;
        const items = [];
        if (can(role, 'member:nickname') && outranks(role, member.role)) {
            items.push(
                <MenuItem
                    key="nickname"
                    icon={<SquarePen size={15} />}
                    onSelect={() => setRenaming(member)}
                >
                    Change nickname
                </MenuItem>,
            );
        }
        if (can(role, 'member:role') && member.role !== 'owner') {
            const next = member.role === 'admin' ? 'member' : 'admin';
            items.push(
                <MenuItem
                    key="role"
                    icon={next === 'admin' ? <Shield size={15} /> : <ShieldOff size={15} />}
                    onSelect={() =>
                        void act(() =>
                            api.patch(`/api/servers/${server.id}/members/${member.userId}`, {
                                role: next,
                            }),
                        )
                    }
                >
                    {next === 'admin' ? 'Make admin' : 'Remove admin'}
                </MenuItem>,
            );
        }
        if (can(role, 'member:kick') && outranks(role, member.role)) {
            items.push(
                <MenuItem
                    key="kick"
                    tone="danger"
                    icon={<UserMinus size={15} />}
                    onSelect={() =>
                        void act(() =>
                            api.delete(`/api/servers/${server.id}/members/${member.userId}`),
                        )
                    }
                >
                    Remove from server
                </MenuItem>,
            );
        }
        if (!items.length) return null;
        return (
            <Menu>
                <MenuTrigger asChild>
                    <IconButton
                        label={`Actions for ${member.name}`}
                        className="opacity-0 group-hover:opacity-100 data-[state=open]:opacity-100"
                    >
                        <MoreHorizontal size={16} />
                    </IconButton>
                </MenuTrigger>
                <MenuContent align="end">{items}</MenuContent>
            </Menu>
        );
    };

    return (
        <aside className="hidden w-60 shrink-0 overflow-y-auto border-l border-line bg-bg px-2 py-4 lg:block">
            {groups.map(({ role: groupRole, label }) => {
                const list = members.filter((m) => m.role === groupRole);
                if (!list.length) return null;
                return (
                    <section key={groupRole} className="mb-5">
                        <h3 className="px-2 pb-1.5 text-[11px] font-semibold tracking-wide text-muted uppercase">
                            {label} — {list.length}
                        </h3>
                        {list.map((member) => (
                            <div
                                key={member.userId}
                                className="group flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-surface-2"
                            >
                                <Avatar
                                    name={member.name}
                                    src={api.assetUrl(member.image)}
                                    size={30}
                                />
                                <span
                                    className="flex-1 truncate text-sm"
                                    title={member.nickname ? member.name : undefined}
                                >
                                    {member.nickname ?? member.name}
                                    {member.userId === me.id && (
                                        <span className="text-muted"> (you)</span>
                                    )}
                                </span>
                                {member.role === 'owner' && (
                                    <Crown size={14} className="text-accent" aria-label="Owner" />
                                )}
                                {actions(member)}
                            </div>
                        ))}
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
