import { useState, type FormEvent, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { has, PERM, type PermissionKey, type Role, type ServerDetail } from '@petal/protocol';
import { strings } from '@petal/strings';
import { Box, Button, Check, cn, Field, IconButton, Input, Notice } from '@petal/ui';
import { errorMessage } from '#app/lib/errors';
import { PHONE, useMediaQuery } from '#app/lib/media';
import {
    permissionGroups,
    ROLE_COLOURS,
    rolesHighestFirst,
    type ServerPermissions,
} from '#app/lib/permissions';
import { keys, membersQuery } from '#app/lib/queries';
import { Content, named, rich } from '#app/lib/rich';
import { useServices } from '#app/lib/services';
import { flash } from '#app/lib/status';
import { usePermissions } from '#app/features/servers/useServer';
import { Group, GroupLabel, GroupRow, PageBody, PageHeader } from './phone';
import { useUnsavedEdit, useUnsavedGuard } from './unsaved';

const s = strings.servers.roles;

// On phones the list and the editor are separate pages, each with its own back.
export function RolesTab({ phone }: { phone?: { onBack(): void } }) {
    const { api, queryClient } = useServices();
    const perms = usePermissions();
    const serverId = perms.detail.server.id;
    const roles = rolesHighestFirst(perms.detail.roles);
    const [selectedId, setSelectedId] = useState<string | null>(
        phone ? null : (roles[0]?.id ?? null),
    );
    const selected = roles.find((r) => r.id === selectedId) ?? null;
    const ranked = roles.filter((r) => !r.everyone);
    const guard = useUnsavedGuard();

    const setRoles = (fn: (roles: Role[]) => Role[]) =>
        queryClient.setQueryData<ServerDetail>(keys.server(serverId), (d) =>
            d ? { ...d, roles: fn(d.roles) } : d,
        );

    const create = async () => {
        try {
            const role = await api.post<Role>(`/api/servers/${serverId}/roles`, {
                name: s.newRole,
            });
            setRoles((list) => [...list.filter((r) => r.id !== role.id), role]);
            setSelectedId(role.id);
            flash(named(s.created, { name: role.name }), 'success');
        } catch (err) {
            flash(errorMessage(err), 'error');
        }
    };

    const move = async (role: Role, by: -1 | 1) => {
        const from = ranked.indexOf(role);
        const order = ranked.map((r) => r.id);
        order.splice(from, 1);
        order.splice(from + by, 0, role.id);
        setRoles((list) =>
            list.map((r) =>
                r.everyone ? r : { ...r, position: order.length - order.indexOf(r.id) },
            ),
        );
        try {
            await api.put(`/api/servers/${serverId}/roles/order`, { roleIds: order });
        } catch (err) {
            flash(errorMessage(err), 'error');
            void queryClient.invalidateQueries({ queryKey: keys.server(serverId) });
        }
    };

    const canMove = (index: number, by: -1 | 1) => {
        const neighbour = ranked[index + by];
        return !!neighbour && perms.editsRole(ranked[index]!) && perms.editsRole(neighbour);
    };

    const editor = selected && (
        <RoleEditor
            key={selected.id}
            role={selected}
            perms={perms}
            onSaved={(role) => {
                setRoles((list) => list.map((r) => (r.id === role.id ? role : r)));
            }}
            onDeleted={() => {
                setRoles((list) => list.filter((r) => r.id !== selected.id));
                setSelectedId(null);
            }}
            moves={
                phone &&
                !selected.everyone && (
                    <div className="flex gap-[2ch]">
                        {([-1, 1] as const).map((by) => (
                            <Button
                                key={by}
                                disabled={!canMove(ranked.indexOf(selected), by)}
                                onClick={() => void move(selected, by)}
                            >
                                {by < 0 ? s.up : s.down}
                            </Button>
                        ))}
                    </div>
                )
            }
        />
    );

    if (phone) {
        const server = <Content>{perms.detail.server.name}</Content>;
        if (selected)
            return (
                <>
                    <PageHeader
                        title={<Content>{selected.name}</Content>}
                        subtitle={rich(s.pageSubtitle, { server })}
                        onBack={() => guard(() => setSelectedId(null))}
                        backLabel={strings.common.back}
                    />
                    <PageBody key={selected.id}>{editor}</PageBody>
                </>
            );
        return (
            <>
                <PageHeader
                    title={s.list}
                    subtitle={server}
                    onBack={phone.onBack}
                    backLabel={strings.common.back}
                />
                <PageBody key="roles">
                    <Group>
                        <GroupRow glyph="+" label={s.create} accent onClick={() => void create()} />
                    </Group>
                    <GroupLabel>{s.highestFirst}</GroupLabel>
                    <RoleRows roles={roles} onOpen={setSelectedId} />
                </PageBody>
            </>
        );
    }

    return (
        <div className="grid grid-cols-[24ch_minmax(0,1fr)] gap-x-[2ch]">
            <div className="flex flex-col gap-2">
                <Button onClick={() => guard(() => void create())}>{s.create}</Button>
                <ul aria-label={s.list} className="flex flex-col">
                    {roles.map((role) => {
                        const index = ranked.indexOf(role);
                        return (
                            <li
                                key={role.id}
                                className={cn(
                                    'group flex items-center gap-[0.5ch] px-[0.5ch]',
                                    role.id === selectedId ? 'bg-select' : 'hover:bg-bg-2',
                                )}
                            >
                                <button
                                    type="button"
                                    aria-pressed={role.id === selectedId}
                                    onClick={() =>
                                        role.id !== selectedId &&
                                        guard(() => setSelectedId(role.id))
                                    }
                                    className="petal-content min-w-0 flex-1 truncate text-left outline-none focus-visible:text-accent"
                                    style={role.color ? { color: role.color } : undefined}
                                >
                                    {role.name}
                                </button>
                                {!role.everyone && (
                                    <>
                                        <IconButton
                                            label={s.moveUp(role.name)}
                                            disabled={!canMove(index, -1)}
                                            onClick={() => void move(role, -1)}
                                            className="disabled:opacity-30"
                                        >
                                            ↑
                                        </IconButton>
                                        <IconButton
                                            label={s.moveDown(role.name)}
                                            disabled={!canMove(index, 1)}
                                            onClick={() => void move(role, 1)}
                                            className="disabled:opacity-30"
                                        >
                                            ↓
                                        </IconButton>
                                    </>
                                )}
                            </li>
                        );
                    })}
                </ul>
            </div>
            {editor || <p className="text-dim">{s.pick}</p>}
        </div>
    );
}

function RoleRows({ roles, onOpen }: { roles: Role[]; onOpen(id: string): void }) {
    const { api } = useServices();
    const serverId = usePermissions().detail.server.id;
    const members = useQuery(membersQuery(api, serverId)).data;
    return (
        <Group label={s.list}>
            {roles.map((role) => {
                const count = members?.filter((m) => m.roleIds.includes(role.id)).length;
                const sub = role.everyone
                    ? s.everyoneSub
                    : [count !== undefined && s.people(count), role.hoist && s.shownSeparately]
                          .filter(Boolean)
                          .join(' · ');
                return (
                    <GroupRow
                        key={role.id}
                        glyph={
                            <span
                                className="inline-block size-3 rounded-full bg-dim align-middle"
                                style={role.color ? { background: role.color } : undefined}
                            />
                        }
                        label={<Content>{role.name}</Content>}
                        sub={sub}
                        chevron
                        onClick={() => onOpen(role.id)}
                    />
                );
            })}
        </Group>
    );
}

function RoleEditor({
    role,
    perms,
    onSaved,
    onDeleted,
    moves,
}: {
    role: Role;
    perms: ServerPermissions;
    onSaved(role: Role): void;
    onDeleted(): void;
    moves?: ReactNode;
}) {
    const phone = useMediaQuery(PHONE);
    const { api } = useServices();
    const serverId = perms.detail.server.id;
    const locked = !perms.editsRole(role);
    const [name, setName] = useState(role.name);
    const [bits, setBits] = useState(role.permissions);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const changes = {
        ...(name.trim() !== role.name && { name: name.trim() }),
        ...(bits !== role.permissions && { permissions: bits }),
    };

    const patch = (body: Partial<Role>) =>
        api.patch<Role>(`/api/servers/${serverId}/roles/${role.id}`, body);

    const unsaved = useUnsavedEdit({
        dirty: Object.keys(changes).length > 0,
        save: async () => {
            const updated = (await patch(changes)) ?? { ...role, ...changes };
            onSaved(updated);
            setName(updated.name);
            setBits(updated.permissions);
            flash(s.saved, 'success');
        },
        reset: () => {
            setName(role.name);
            setBits(role.permissions);
        },
    });

    const saveNow = async (body: Pick<Partial<Role>, 'color' | 'hoist'>) => {
        onSaved({ ...role, ...body });
        try {
            onSaved((await patch(body)) ?? { ...role, ...body });
        } catch (err) {
            onSaved(role);
            flash(errorMessage(err), 'error');
        }
    };

    const run = async (fn: () => Promise<void>) => {
        setBusy(true);
        setError(null);
        try {
            await fn();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    const save = (e: FormEvent) => {
        e.preventDefault();
        if (name.trim()) void unsaved.save();
    };

    const remove = () =>
        run(async () => {
            await api.delete(`/api/servers/${serverId}/roles/${role.id}`);
            onDeleted();
            flash(named(s.deleted, { name: role.name }));
        });

    const toggle = (key: PermissionKey, on: boolean) =>
        setBits((b) => (on ? b | PERM[key] : b & ~PERM[key]));

    return (
        <form onSubmit={save} className="flex min-w-0 flex-col gap-3">
            {error && <Notice tone="error">{error}</Notice>}
            {locked && <Notice>{s.locked}</Notice>}
            {role.everyone ? (
                <p className="text-dim">{s.everyoneHint}</p>
            ) : (
                <>
                    <Field label={s.name}>
                        <Input
                            required
                            maxLength={32}
                            disabled={locked}
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                        />
                    </Field>
                    <div
                        role="radiogroup"
                        aria-label={s.colour}
                        className={cn(
                            'flex flex-wrap items-center',
                            phone ? 'gap-[1.5ch]' : 'gap-[1ch]',
                        )}
                    >
                        <span className={cn('text-dim', phone && 'w-full')}>{s.colour}</span>
                        <button
                            type="button"
                            role="radio"
                            aria-checked={role.color === null}
                            disabled={locked}
                            onClick={() => role.color !== null && void saveNow({ color: null })}
                            className={cn(
                                'px-[0.5ch] outline-none focus-visible:text-accent disabled:opacity-50',
                                phone && 'h-[40px] rounded-box border border-line px-[1.5ch]',
                                role.color === null
                                    ? 'text-fg underline'
                                    : 'text-dim hover:text-fg',
                            )}
                        >
                            {s.noColour}
                        </button>
                        {ROLE_COLOURS.map((hex) => (
                            <button
                                key={hex}
                                type="button"
                                role="radio"
                                aria-checked={role.color === hex}
                                aria-label={s.colourOption(hex)}
                                disabled={locked}
                                onClick={() => role.color !== hex && void saveNow({ color: hex })}
                                style={phone ? undefined : { color: hex }}
                                className={cn(
                                    'outline-none focus-visible:ring-1 focus-visible:ring-accent disabled:opacity-50',
                                    phone &&
                                        'grid size-[40px] place-items-center rounded-box border border-line hover:bg-bg-2 aria-checked:border-fg',
                                )}
                            >
                                {phone ? (
                                    <span
                                        className={cn(
                                            'rounded-[4px]',
                                            role.color === hex ? 'size-[26px]' : 'size-[20px]',
                                        )}
                                        style={{ background: hex }}
                                    />
                                ) : role.color === hex ? (
                                    '■'
                                ) : (
                                    '□'
                                )}
                            </button>
                        ))}
                    </div>
                    <Check
                        checked={role.hoist}
                        disabled={locked}
                        onChange={(hoist) => void saveNow({ hoist })}
                    >
                        {s.hoist}
                    </Check>
                </>
            )}
            <div className="flex flex-col gap-2">
                <span className="text-dim">{s.permissions}</span>
                {(Object.keys(permissionGroups) as Array<keyof typeof permissionGroups>).map(
                    (group) => {
                        const checks = permissionGroups[group].map((key) => (
                            <Check
                                key={key}
                                checked={has(bits, key)}
                                disabled={locked || !perms.holds(key)}
                                onChange={(on) => toggle(key, on)}
                            >
                                {s.perms[key]}
                            </Check>
                        ));
                        return phone ? (
                            <section key={group} className="mt-2 flex flex-col gap-2">
                                <h3 className="text-[0.9em] text-dim">{s.groups[group]}</h3>
                                {checks}
                            </section>
                        ) : (
                            <Box key={group} title={s.groups[group]} className="flex flex-col">
                                {checks}
                            </Box>
                        );
                    },
                )}
            </div>
            {!locked && moves}
            {!role.everyone && !locked && (
                <div>
                    {confirmDelete ? (
                        <span className="flex flex-wrap items-center gap-[2ch]">
                            <span className="text-err">{s.confirmDelete}</span>
                            <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
                                {s.keep}
                            </Button>
                            <Button variant="danger" disabled={busy} onClick={() => void remove()}>
                                {strings.common.delete}
                            </Button>
                        </span>
                    ) : (
                        <Button variant="danger" onClick={() => setConfirmDelete(true)}>
                            {s.deleteRole}
                        </Button>
                    )}
                </div>
            )}
        </form>
    );
}
