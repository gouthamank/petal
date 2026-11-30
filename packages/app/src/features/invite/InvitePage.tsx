import { useState } from 'react';
import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import type { ServerSummary } from '@petal/protocol';
import { strings } from '@petal/strings';
import { Avatar, Button, Notice, Spinner } from '@petal/ui';
import { AuthCard, linkClass } from '#app/features/auth/AuthLayout';
import { upsertBy } from '#app/lib/channels';
import { errorMessage } from '#app/lib/errors';
import { invitePreviewQuery, keys, meQuery } from '#app/lib/queries';
import { Content, rich } from '#app/lib/rich';
import { useServices } from '#app/lib/services';

const s = strings.invite;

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
            <AuthCard title={s.title}>
                <p className="text-dim">
                    <Spinner /> {s.loading}
                </p>
            </AuthCard>
        );
    }

    if (!preview.data) {
        return (
            <AuthCard
                title={s.unavailable}
                footer={
                    <Link to="/" className={linkClass}>
                        {s.goHome}
                    </Link>
                }
            >
                <Notice tone="error">{s.invalid}</Notice>
            </AuthCard>
        );
    }

    const { server, memberCount } = preview.data;
    return (
        <AuthCard title={s.invited}>
            <div className="flex items-center gap-[2ch]">
                <Avatar name={server.name} src={api.assetUrl(server.icon)} size={48} />
                <div>
                    <div className="petal-content font-bold">{server.name}</div>
                    <div className="text-dim">{s.members(memberCount)}</div>
                </div>
            </div>
            {error && <Notice tone="error">{error}</Notice>}
            <div className="flex justify-end">
                {me ? (
                    <Button variant="primary" onClick={() => void accept()} disabled={busy}>
                        {busy
                            ? s.joining
                            : rich(s.join, { server: <Content>{server.name}</Content> })}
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
                        {s.signIn}
                    </Button>
                )}
            </div>
        </AuthCard>
    );
}
