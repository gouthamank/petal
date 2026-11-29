import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import {
    AVATAR_TYPES,
    can,
    type Server,
    type ServerDetail,
    type ServerSummary,
} from '@petal/protocol';
import { Button, cn, Dialog, Field, IconButton, Input, Notice } from '@petal/ui';
import { errorMessage } from '../../../lib/errors';
import { invitesQuery, keys } from '../../../lib/queries';
import { useServices } from '../../../lib/services';
import { ServerIcon } from '../../shell/ServerIcon';
import { useServer } from '../useServer';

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

    const tabs: Array<{ id: Tab; label: string; show: boolean }> = [
        { id: 'general', label: 'General', show: can(role, 'server:manage') },
        { id: 'invites', label: 'Invites', show: can(role, 'invite:manage') },
        { id: 'danger', label: 'Delete', show: can(role, 'server:delete') },
    ];

    return (
        <Dialog
            open={open}
            onOpenChange={onOpenChange}
            title="Server settings"
            className="max-w-lg"
        >
            <div className="flex gap-1 rounded-full bg-surface-2 p-1">
                {tabs
                    .filter((t) => t.show)
                    .map((t) => (
                        <button
                            key={t.id}
                            type="button"
                            onClick={() => setTab(t.id)}
                            className={cn(
                                'flex-1 rounded-full px-3 py-1.5 text-sm font-medium transition',
                                tab === t.id
                                    ? 'bg-surface text-ink shadow-sm'
                                    : 'text-muted hover:text-ink',
                            )}
                        >
                            {t.label}
                        </button>
                    ))}
            </div>
            {tab === 'general' && <GeneralTab server={server} />}
            {tab === 'invites' && <InvitesTab serverId={server.id} />}
            {tab === 'danger' && <DeleteTab server={server} onDone={() => onOpenChange(false)} />}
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
    const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(
        null,
    );
    const [busy, setBusy] = useState(false);

    const run = async (fn: () => Promise<Server>, success: string) => {
        setBusy(true);
        try {
            update(await fn());
            setMessage({ tone: 'success', text: success });
        } catch (err) {
            setMessage({ tone: 'error', text: errorMessage(err) });
        } finally {
            setBusy(false);
        }
    };

    const rename = (e: FormEvent) => {
        e.preventDefault();
        void run(() => api.patch<Server>(`/api/servers/${server.id}`, { name }), 'Name saved.');
    };

    const upload = (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        const form = new FormData();
        form.append('file', file);
        void run(() => api.post<Server>(`/api/servers/${server.id}/icon`, form), 'Icon updated.');
    };

    return (
        <div className="flex flex-col gap-5">
            {message && <Notice tone={message.tone}>{message.text}</Notice>}
            <div className="flex items-center gap-4">
                <ServerIcon
                    name={server.name}
                    icon={server.icon}
                    size={64}
                    className="rounded-2xl bg-surface-2"
                />
                <div className="flex flex-col gap-1">
                    <Button
                        variant="quiet"
                        disabled={busy}
                        onClick={() => fileInput.current?.click()}
                    >
                        Upload icon
                    </Button>
                    <span className="text-xs text-muted">Square image, up to 2 MB</span>
                </div>
                <input
                    ref={fileInput}
                    type="file"
                    accept={AVATAR_TYPES.join(',')}
                    className="hidden"
                    onChange={upload}
                />
            </div>
            <form onSubmit={rename} className="flex items-end gap-3">
                <div className="flex-1">
                    <Field label="Server name">
                        <Input
                            required
                            maxLength={48}
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                        />
                    </Field>
                </div>
                <Button type="submit" disabled={busy || name.trim() === server.name}>
                    Save
                </Button>
            </form>
        </div>
    );
}

function InvitesTab({ serverId }: { serverId: string }) {
    const { api } = useServices();
    const { data: invites, refetch, isLoading } = useQuery(invitesQuery(api, serverId));
    const [error, setError] = useState<string | null>(null);

    const revoke = async (code: string) => {
        try {
            await api.delete(`/api/invites/${code}`);
            await refetch();
        } catch (err) {
            setError(errorMessage(err));
        }
    };

    if (isLoading) return <p className="text-sm text-muted">Loading…</p>;
    if (!invites?.length) return <p className="text-sm text-muted">No active invites.</p>;

    return (
        <div className="flex flex-col gap-2">
            {error && <Notice tone="error">{error}</Notice>}
            {invites.map((invite) => (
                <div
                    key={invite.code}
                    className="flex items-center gap-3 rounded-xl border border-line px-3 py-2"
                >
                    <code className="font-mono text-sm">{invite.code}</code>
                    <span className="flex-1 truncate text-xs text-muted">
                        by {invite.creatorName} · {invite.uses}
                        {invite.maxUses ? `/${invite.maxUses}` : ''} uses ·{' '}
                        {invite.expiresAt
                            ? `expires ${new Date(invite.expiresAt).toLocaleString()}`
                            : 'never expires'}
                    </span>
                    <IconButton
                        label={`Revoke ${invite.code}`}
                        onClick={() => void revoke(invite.code)}
                    >
                        <Trash2 size={15} />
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
        } catch (err) {
            setError(errorMessage(err));
            setBusy(false);
        }
    };

    return (
        <form onSubmit={remove} className="flex flex-col gap-4">
            {error && <Notice tone="error">{error}</Notice>}
            <p className="text-sm">
                This permanently deletes <strong>{server.name}</strong>, its channels and invites
                for everyone.
            </p>
            <Field label={`Type ${server.name} to confirm`}>
                <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </Field>
            <Button type="submit" variant="danger" disabled={busy || confirm !== server.name}>
                Delete server
            </Button>
        </form>
    );
}
