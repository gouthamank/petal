import { useState } from 'react';
import type { Member } from '@petal/protocol';
import { strings } from '@petal/strings';
import { Button, Check, Dialog, DialogFooter, Notice } from '@petal/ui';
import { upsertBy } from '#app/lib/channels';
import { errorMessage } from '#app/lib/errors';
import { rolesHighestFirst } from '#app/lib/permissions';
import { keys } from '#app/lib/queries';
import { Content, rich } from '#app/lib/rich';
import { useServices } from '#app/lib/services';
import { flash } from '#app/lib/status';
import { usePermissions } from '#app/features/servers/useServer';

const s = strings.servers.memberRoles;

export function MemberRolesDialog({
    open,
    onOpenChange,
    member,
}: {
    open: boolean;
    onOpenChange(open: boolean): void;
    member: Member;
}) {
    const { api, queryClient } = useServices();
    const perms = usePermissions();
    const serverId = perms.detail.server.id;
    const assignable = rolesHighestFirst(perms.detail.roles).filter(perms.assigns);
    const [picked, setPicked] = useState(() => new Set(member.roleIds));
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const toggle = (id: string, on: boolean) =>
        setPicked((prev) => {
            const next = new Set(prev);
            if (on) next.add(id);
            else next.delete(id);
            return next;
        });

    const save = async () => {
        setBusy(true);
        setError(null);
        try {
            const locked = member.roleIds.filter((id) => !assignable.some((r) => r.id === id));
            const roleIds = [
                ...locked,
                ...assignable.filter((r) => picked.has(r.id)).map((r) => r.id),
            ];
            const updated = await api.patch<Member>(
                `/api/servers/${serverId}/members/${member.userId}`,
                { roleIds },
            );
            queryClient.setQueryData<Member[]>(keys.members(serverId), (list) =>
                list && updated ? upsertBy(list, updated, (m) => m.userId) : list,
            );
            flash(s.saved, 'success');
            onOpenChange(false);
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    const changed = assignable.some((r) => picked.has(r.id) !== member.roleIds.includes(r.id));

    return (
        <Dialog
            open={open}
            onOpenChange={onOpenChange}
            title={rich(s.title, { name: <Content>{member.name}</Content> })}
            description={perms.owner || perms.admin ? undefined : s.description}
        >
            {error && <Notice tone="error">{error}</Notice>}
            {assignable.length ? (
                <div className="flex flex-col">
                    {assignable.map((role) => (
                        <Check
                            key={role.id}
                            checked={picked.has(role.id)}
                            onChange={(on) => toggle(role.id, on)}
                        >
                            <span
                                className="petal-content"
                                style={role.color ? { color: role.color } : undefined}
                            >
                                {role.name}
                            </span>
                        </Check>
                    ))}
                </div>
            ) : (
                <p className="text-dim">{s.none}</p>
            )}
            <DialogFooter>
                <Button variant="ghost" onClick={() => onOpenChange(false)}>
                    {strings.common.cancel}
                </Button>
                <Button variant="primary" disabled={busy || !changed} onClick={() => void save()}>
                    {strings.common.save}
                </Button>
            </DialogFooter>
        </Dialog>
    );
}
