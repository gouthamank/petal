import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
    AVATAR_TYPES,
    can,
    type Server,
    type ServerDetail,
    type ServerSummary,
} from '@petal/protocol';
import { strings } from '@petal/strings';
import { Avatar, Button, Dialog, Field, IconButton, Input, Notice, Spinner, Tabs } from '@petal/ui';
import { errorMessage } from '#app/lib/errors';
import { invitesQuery, keys } from '#app/lib/queries';
import { Content, named, rich } from '#app/lib/rich';
import { useServices } from '#app/lib/services';
import { flash } from '#app/lib/status';
import { useServer } from '#app/features/servers/useServer';

const s = strings.servers.settings;

type Tab = 'general' | 'invites' | 'danger';

export function ServerSettingsDialog({
    open,
    onOpenChange,
    initialTab,
}: {
    open: boolean;
    onOpenChange(open: boolean): void;
    initialTab: Tab;
}) {
    const { server, role } = useServer();
    const [tab, setTab] = useState<Tab>(initialTab);
    useEffect(() => {
        if (open) setTab(initialTab);
    }, [open, initialTab]);

    const tabs = (
        [
            can(role, 'server:manage') && 'general',
            can(role, 'invite:manage') && 'invites',
            can(role, 'server:delete') && 'danger',
        ] as const
    )
        .filter((t): t is Tab => !!t)
        .map((value) => ({ value, label: s.tabs[value] }));

    return (
        <Dialog
            open={open}
            onOpenChange={onOpenChange}
            title={rich(s.title, { server: <Content>{server.name}</Content> })}
        >
            <Tabs value={tab} onChange={setTab} tabs={tabs} />
            <div key={tab} className="flex animate-fade-in flex-col gap-4">
                {tab === 'general' && <GeneralTab server={server} />}
                {tab === 'invites' && <InvitesTab serverId={server.id} />}
                {tab === 'danger' && (
                    <DeleteTab server={server} onDone={() => onOpenChange(false)} />
                )}
            </div>
        </Dialog>
    );
}

function useServerCache() {
    const queryClient = useQueryClient();
    return (server: Server) => {
        queryClient.setQueryData<ServerDetail>(keys.server(server.id), (d) =>
            d ? { ...d, server } : d,
        );
        queryClient.setQueryData<ServerSummary[]>(keys.servers, (list) =>
            list?.map((s) => (s.id === server.id ? { ...s, ...server } : s)),
        );
    };
}

function GeneralTab({ server }: { server: Server }) {
    const { api } = useServices();
    const update = useServerCache();
    const fileInput = useRef<HTMLInputElement>(null);
    const [name, setName] = useState(server.name);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const run = async (fn: () => Promise<Server>, success: string) => {
        setBusy(true);
        setError(null);
        try {
            update(await fn());
            flash(success, 'success');
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    const rename = (e: FormEvent) => {
        e.preventDefault();
        void run(() => api.patch<Server>(`/api/servers/${server.id}`, { name }), s.nameSaved);
    };

    const upload = (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        const form = new FormData();
        form.append('file', file);
        void run(() => api.post<Server>(`/api/servers/${server.id}/icon`, form), s.iconUpdated);
    };

    return (
        <>
            {error && <Notice tone="error">{error}</Notice>}
            <div className="flex items-center gap-[2ch]">
                <Avatar name={server.name} src={api.assetUrl(server.icon)} size={48} />
                <div className="flex flex-col">
                    <Button disabled={busy} onClick={() => fileInput.current?.click()}>
                        {s.uploadIcon}
                    </Button>
                    <span className="text-dim">{s.iconRules}</span>
                </div>
                {busy && <Spinner />}
                <input
                    ref={fileInput}
                    type="file"
                    accept={AVATAR_TYPES.join(',')}
                    className="hidden"
                    onChange={upload}
                />
            </div>
            <form onSubmit={rename} className="flex items-end gap-[2ch]">
                <div className="flex-1">
                    <Field label={s.name}>
                        <Input
                            required
                            maxLength={48}
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                        />
                    </Field>
                </div>
                <Button
                    type="submit"
                    variant="primary"
                    disabled={busy || name.trim() === server.name}
                    className="pb-1.5"
                >
                    {strings.common.save}
                </Button>
            </form>
        </>
    );
}

function InvitesTab({ serverId }: { serverId: string }) {
    const { api } = useServices();
    const { data: invites, refetch, isLoading } = useQuery(invitesQuery(api, serverId));

    const revoke = async (code: string) => {
        try {
            await api.delete(`/api/invites/${code}`);
            await refetch();
            flash(named(s.revoked, { code }));
        } catch (err) {
            flash(errorMessage(err), 'error');
        }
    };

    if (isLoading)
        return (
            <p className="text-dim">
                <Spinner /> {s.loadingInvites}
            </p>
        );
    if (!invites?.length) return <p className="text-dim">{s.noInvites}</p>;

    return (
        <div className="grid grid-cols-[10ch_1fr_auto] gap-x-[2ch]">
            <span className="text-dim">{s.code}</span>
            <span className="text-dim">{s.details}</span>
            <span />
            {invites.map((invite) => (
                <div key={invite.code} className="contents">
                    <code className="text-accent">{invite.code}</code>
                    <span className="truncate text-dim">
                        <Content>{invite.creatorName}</Content> ·{' '}
                        {s.uses(invite.uses, invite.maxUses)} ·{' '}
                        {invite.expiresAt
                            ? rich(s.until, {
                                  date: (
                                      <Content>
                                          {new Date(invite.expiresAt).toLocaleString()}
                                      </Content>
                                  ),
                              })
                            : s.neverExpires}
                    </span>
                    <IconButton
                        label={s.revoke(invite.code)}
                        onClick={() => void revoke(invite.code)}
                    >
                        ✗
                    </IconButton>
                </div>
            ))}
        </div>
    );
}

function DeleteTab({ server, onDone }: { server: Server; onDone(): void }) {
    const { api, queryClient } = useServices();
    const navigate = useNavigate();
    const [confirm, setConfirm] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const remove = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        try {
            await api.delete(`/api/servers/${server.id}`);
            queryClient.setQueryData<ServerSummary[]>(keys.servers, (list) =>
                list?.filter((s) => s.id !== server.id),
            );
            onDone();
            await navigate({ to: '/' });
            queryClient.removeQueries({ queryKey: keys.server(server.id) });
            flash(named(s.deleted, { name: server.name }));
        } catch (err) {
            setError(errorMessage(err));
            setBusy(false);
        }
    };

    return (
        <form onSubmit={remove} className="flex flex-col gap-4">
            {error && <Notice tone="error">{error}</Notice>}
            <p>
                {rich(s.deleteWarning, {
                    server: <span className="petal-content text-err">{server.name}</span>,
                })}
            </p>
            <Field label={rich(s.deleteConfirm, { server: <Content>{server.name}</Content> })}>
                <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </Field>
            <div>
                <Button type="submit" variant="danger" disabled={busy || confirm !== server.name}>
                    {s.deleteServer}
                </Button>
            </div>
        </form>
    );
}
