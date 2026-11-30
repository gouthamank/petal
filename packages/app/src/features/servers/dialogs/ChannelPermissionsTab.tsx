import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
    channelPermissionKeys,
    channelPermissions,
    has,
    PERM,
    type Channel,
    type Override,
    type PermissionKey,
    type Role,
} from '@petal/protocol';
import { strings } from '@petal/strings';
import {
    Box,
    Button,
    Check,
    Choice,
    cn,
    Field,
    IconButton,
    Notice,
    Select,
    Spinner,
} from '@petal/ui';
import { rolesHighestFirst } from '#app/lib/permissions';
import { keys, overridesQuery } from '#app/lib/queries';
import { Content, rich } from '#app/lib/rich';
import { useServices } from '#app/lib/services';
import { flash } from '#app/lib/status';
import { usePermissions } from '#app/features/servers/useServer';
import { activeRowClass, rowClass } from '#app/features/nav/NavPane';
import { useUnsavedEdit } from './unsaved';

const s = strings.servers.channelPermissions;
const names = strings.servers.roles.perms;

type State = 'allow' | 'default' | 'deny';

const voiceOnly = new Set<PermissionKey>([
    'connect',
    'speak',
    'video',
    'muteMembers',
    'deafenMembers',
    'moveMembers',
]);
const textOnly = new Set<PermissionKey>([
    'sendMessages',
    'attachFiles',
    'addReactions',
    'manageMessages',
]);

export function ChannelPermissionsTab({
    channel,
    onEditRoles,
}: {
    channel: Channel;
    onEditRoles?(): void;
}) {
    const { api, queryClient } = useServices();
    const perms = usePermissions();
    const { data, isLoading } = useQuery(overridesQuery(api, channel.id));
    const [draft, setDraft] = useState<Override[] | null>(null);
    const [selected, setSelected] = useState<string | null>(null);

    useUnsavedEdit({
        dirty: draft !== null && JSON.stringify(draft) !== JSON.stringify(data),
        save: async () => {
            const kept = (draft ?? []).filter((o) => o.allow || o.deny);
            await api.put(`/api/channels/${channel.id}/overrides`, { overrides: kept });
            queryClient.setQueryData(keys.overrides(channel.id), kept);
            setDraft(null);
            void queryClient.invalidateQueries({ queryKey: keys.server(channel.serverId) });
            flash(s.saved, 'success');
        },
        reset: () => setDraft(null),
    });

    if (isLoading || !data)
        return (
            <p className="text-dim">
                <Spinner /> {s.loading}
            </p>
        );

    const overrides = draft ?? data;
    const roles = rolesHighestFirst(perms.detail.roles);
    const everyone = roles.find((r) => r.everyone)!;
    const voice = channel.type === 'voice';
    const postKey: PermissionKey = voice ? 'speak' : 'sendMessages';
    const mode = voice ? 'voice' : 'text';
    const applicable = channelPermissionKeys.filter((k) =>
        voice ? !textOnly.has(k) : !voiceOnly.has(k),
    );
    const isAdmin = (roleId: string) => {
        const role = roles.find((r) => r.id === roleId);
        return !!role && has(role.permissions, 'administrator');
    };
    const nameOf = (roleId: string) => roles.find((r) => r.id === roleId)?.name ?? roleId;
    const find = (roleId: string) => overrides.find((o) => o.roleId === roleId);
    const stateOf = (roleId: string, key: PermissionKey): State => {
        const o = find(roleId);
        return o && o.allow & PERM[key] ? 'allow' : o && o.deny & PERM[key] ? 'deny' : 'default';
    };

    const setState = (roleId: string, key: PermissionKey, state: State) => {
        const bit = PERM[key];
        const o = find(roleId) ?? { roleId, allow: 0, deny: 0 };
        const next = {
            ...o,
            allow: state === 'allow' ? o.allow | bit : o.allow & ~bit,
            deny: state === 'deny' ? o.deny | bit : o.deny & ~bit,
        };
        setDraft(
            find(roleId)
                ? overrides.map((x) => (x.roleId === roleId ? next : x))
                : [...overrides, next],
        );
    };

    // Assumes the role can see the channel, or every other row reads "not allowed" in a private one.
    const defaultFor = (roleId: string, key: PermissionKey) => {
        const others = overrides.filter((o) => o.roleId !== roleId);
        const seeing =
            key === 'viewChannel' || roleId === everyone.id
                ? others
                : [...others, { roleId, allow: PERM.viewChannel, deny: 0 }];
        return has(
            channelPermissions({
                userId: '',
                ownerId: perms.detail.server.ownerId,
                roles,
                memberRoleIds: roleId === everyone.id ? [] : [roleId],
                overrides: seeing,
            }),
            key,
        );
    };

    const isPrivate = stateOf(everyone.id, 'viewChannel') === 'deny';
    const isReadOnly = stateOf(everyone.id, postKey) === 'deny';
    const current = overrides.find((o) => o.roleId === selected) ?? overrides[0] ?? null;
    const taken = new Set(overrides.map((o) => o.roleId));
    const others = roles.filter((r) => !r.everyone);

    const add = (roleId: string) => {
        setDraft([...overrides, { roleId, allow: 0, deny: 0 }]);
        setSelected(roleId);
    };

    return (
        <div className="flex flex-col gap-4">
            {onEditRoles && (
                <Button className="self-start" onClick={onEditRoles}>
                    {s.editRoles}
                </Button>
            )}

            <Preset
                label={s.private}
                hint={s.privateHint}
                on={isPrivate}
                onToggle={(on) => setState(everyone.id, 'viewChannel', on ? 'deny' : 'default')}
                pickLabel={s.whoCanSee}
                permission="viewChannel"
                roles={others}
                stateOf={stateOf}
                setState={setState}
                locked={!perms.holds('viewChannel')}
            />
            <Preset
                label={s.readOnly[mode]}
                hint={s.readOnlyHint[mode]}
                on={isReadOnly}
                onToggle={(on) => setState(everyone.id, postKey, on ? 'deny' : 'default')}
                pickLabel={s.whoCanPost[mode]}
                permission={postKey}
                roles={others}
                stateOf={stateOf}
                setState={setState}
                locked={!perms.holds(postKey)}
            />

            <Box
                title={rich(s.exceptions, {
                    channel: (
                        <Content>
                            {voice ? '♪ ' : '#'}
                            {channel.name}
                        </Content>
                    ),
                })}
                className="grid gap-x-[2ch] gap-y-2 sm:grid-cols-[22ch_minmax(0,1fr)]"
            >
                <div className="flex flex-col gap-1">
                    {overrides.map((o) => (
                        <div
                            key={o.roleId}
                            className={cn(
                                rowClass,
                                'px-0',
                                current?.roleId === o.roleId && activeRowClass,
                            )}
                        >
                            <button
                                type="button"
                                aria-pressed={current?.roleId === o.roleId}
                                onClick={() => setSelected(o.roleId)}
                                className="petal-content min-w-0 flex-1 truncate px-[1ch] text-left outline-none"
                            >
                                {nameOf(o.roleId)}
                            </button>
                            <IconButton
                                label={s.remove(nameOf(o.roleId))}
                                onClick={() =>
                                    setDraft(overrides.filter((x) => x.roleId !== o.roleId))
                                }
                            >
                                ✗
                            </IconButton>
                        </div>
                    ))}
                    <Field label={s.add}>
                        <Select value="" onChange={(e) => e.target.value && add(e.target.value)}>
                            <option value="">{s.choose}</option>
                            {roles
                                .filter((r) => !taken.has(r.id) && !isAdmin(r.id))
                                .map((r) => (
                                    <option key={r.id} value={r.id}>
                                        {r.name}
                                    </option>
                                ))}
                        </Select>
                    </Field>
                </div>
                <div className="flex min-w-0 flex-col gap-3">
                    {!current ? (
                        <p className="text-dim">{s.none}</p>
                    ) : (
                        <>
                            {isAdmin(current.roleId) && (
                                <Notice>
                                    {rich(s.adminRole, {
                                        role: <Content>{nameOf(current.roleId)}</Content>,
                                    })}
                                </Notice>
                            )}
                            <p className="text-dim">
                                {current.roleId === everyone.id
                                    ? s.defaultEveryone
                                    : rich(s.defaultRole, {
                                          role: <Content>{nameOf(current.roleId)}</Content>,
                                      })}
                            </p>
                            <b>
                                {rich(s.editing, {
                                    target: <Content>{nameOf(current.roleId)}</Content>,
                                })}
                            </b>
                            {applicable.map((key) => (
                                <div key={key} className="flex flex-col gap-1">
                                    <div>
                                        {names[key]}{' '}
                                        <span className="text-dim">· {s.describe[key]}</span>
                                    </div>
                                    <Choice<State>
                                        label={names[key]}
                                        value={stateOf(current.roleId, key)}
                                        disabled={!perms.holds(key) || isAdmin(current.roleId)}
                                        onChange={(state) => setState(current.roleId, key, state)}
                                        options={[
                                            { value: 'deny', label: s.deny },
                                            {
                                                value: 'default',
                                                label: defaultFor(current.roleId, key)
                                                    ? s.defaultOn
                                                    : s.defaultOff,
                                            },
                                            { value: 'allow', label: s.allow },
                                        ]}
                                    />
                                </div>
                            ))}
                        </>
                    )}
                </div>
            </Box>
        </div>
    );
}

function Preset({
    label,
    hint,
    on,
    onToggle,
    pickLabel,
    permission,
    roles,
    stateOf,
    setState,
    locked,
}: {
    label: string;
    hint: string;
    on: boolean;
    onToggle(on: boolean): void;
    pickLabel: string;
    permission: PermissionKey;
    roles: Role[];
    stateOf(roleId: string, key: PermissionKey): State;
    setState(roleId: string, key: PermissionKey, state: State): void;
    locked: boolean;
}) {
    return (
        <div className="flex flex-col gap-2">
            <Check checked={on} onChange={onToggle}>
                {label} <span className="text-dim">· {hint}</span>
            </Check>
            {on && roles.length > 0 && (
                <div className="ml-[4ch] flex flex-col gap-1 border-l border-line pl-[2ch]">
                    <span className="text-dim">{pickLabel}</span>
                    {roles.map((r) => {
                        const admin = has(r.permissions, 'administrator');
                        return (
                            <Check
                                key={r.id}
                                disabled={locked || admin}
                                checked={admin || stateOf(r.id, permission) === 'allow'}
                                onChange={(checked) =>
                                    setState(r.id, permission, checked ? 'allow' : 'default')
                                }
                            >
                                <Content>{r.name}</Content>
                                {admin && <span className="text-dim"> · {s.alwaysAccess}</span>}
                            </Check>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
