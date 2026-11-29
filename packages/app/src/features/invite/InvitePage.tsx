import { useState } from 'react';
import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import type { ServerSummary } from '@petal/protocol';
import { Button, Notice } from '@petal/ui';
import { AuthCard, linkClass } from '../auth/AuthLayout';
import { upsertBy } from '../../lib/channels';
import { errorMessage } from '../../lib/errors';
import { invitePreviewQuery, keys, meQuery } from '../../lib/queries';
import { useServices } from '../../lib/services';
import { ServerIcon } from '../shell/ServerIcon';

export function InvitePage() {
    const { api, queryClient } = useServices();
    const navigate = useNavigate();
    const { code } = useParams({ from: '/public/invite/$code' });
    const preview = useQuery(invitePreviewQuery(api, code));
    const me = useQuery(meQuery(api)).data;
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const accept = async () => {
        setBusy(true);
        setError(null);
        try {
            const server = await api.post<ServerSummary>(`/api/invites/${code}/accept`);
            queryClient.setQueryData<ServerSummary[]>(keys.servers, (list) =>
                list ? upsertBy(list, server, (s) => s.id) : list,
            );
            await navigate({ to: '/servers/$serverId', params: { serverId: server.id } });
        } catch (err) {
            setError(errorMessage(err));
            setBusy(false);
        }
    };

    if (preview.isLoading) return <AuthCard title="Loading invite…">{null}</AuthCard>;

    if (!preview.data) {
        return (
            <AuthCard
                title="Invite unavailable"
                footer={
                    <Link to="/" className={linkClass}>
                        Go to Petal
                    </Link>
                }
            >
                <Notice tone="error">This invite is invalid or has expired.</Notice>
            </AuthCard>
        );
    }

    const { server, memberCount } = preview.data;
    return (
        <AuthCard
            title={server.name}
            subtitle={`You've been invited to join · ${memberCount} member${memberCount === 1 ? '' : 's'}`}
        >
            <div className="flex justify-center">
                <ServerIcon
                    name={server.name}
                    icon={server.icon}
                    size={72}
                    className="rounded-3xl bg-surface-2"
                />
            </div>
            {error && <Notice tone="error">{error}</Notice>}
            {me ? (
                <Button onClick={() => void accept()} disabled={busy}>
                    {busy ? 'Joining…' : `Join ${server.name}`}
                </Button>
            ) : (
                <Button
                    onClick={() =>
                        void navigate({ to: '/sign-in', search: { redirect: `/invite/${code}` } })
                    }
                >
                    Sign in to join
                </Button>
            )}
        </AuthCard>
    );
}
