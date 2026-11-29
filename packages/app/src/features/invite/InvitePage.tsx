import { useState } from 'react';
import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import type { ServerSummary } from '@petal/protocol';
import { Avatar, Button, Notice, Spinner } from '@petal/ui';
import { AuthCard, linkClass } from '#app/features/auth/AuthLayout';
import { upsertBy } from '#app/lib/channels';
import { errorMessage } from '#app/lib/errors';
import { invitePreviewQuery, keys, meQuery } from '#app/lib/queries';
import { useServices } from '#app/lib/services';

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

    if (preview.isLoading) {
        return (
            <AuthCard title="invite">
                <p className="text-dim">
                    <Spinner /> loading invite…
                </p>
            </AuthCard>
        );
    }

    if (!preview.data) {
        return (
            <AuthCard
                title="invite unavailable"
                footer={
                    <Link to="/" className={linkClass}>
                        go to petal
                    </Link>
                }
            >
                <Notice tone="error">this invite is invalid or has expired.</Notice>
            </AuthCard>
        );
    }

    const { server, memberCount } = preview.data;
    return (
        <AuthCard title="you're invited">
            <div className="flex items-center gap-[2ch]">
                <Avatar name={server.name} src={api.assetUrl(server.icon)} size={48} />
                <div>
                    <div className="font-bold">{server.name}</div>
                    <div className="text-dim">
                        {memberCount} member{memberCount === 1 ? '' : 's'}
                    </div>
                </div>
            </div>
            {error && <Notice tone="error">{error}</Notice>}
            <div className="flex justify-end">
                {me ? (
                    <Button variant="primary" onClick={() => void accept()} disabled={busy}>
                        {busy ? 'joining…' : `join ${server.name}`}
                    </Button>
                ) : (
                    <Button
                        variant="primary"
                        onClick={() =>
                            void navigate({
                                to: '/sign-in',
                                search: { redirect: `/invite/${code}` },
                            })
                        }
                    >
                        sign in to join
                    </Button>
                )}
            </div>
        </AuthCard>
    );
}
