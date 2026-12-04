import { useState } from 'react';
import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import type { ServerSummary } from '@petal/protocol';
import { strings } from '@petal/strings';
import { Avatar, Notice, Spinner } from '@petal/ui';
import { AuthButton, AuthCard, linkClass } from '#app/features/auth/AuthLayout';
import { upsertBy } from '#app/lib/channels';
import { errorMessage } from '#app/lib/errors';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { invitePreviewQuery, keys, meQuery } from '#app/lib/queries';
import { Content, rich } from '#app/lib/rich';
import { useServices } from '#app/lib/services';

const s = strings.invite;

export function InvitePage() {
    const { api, queryClient } = useServices();
    const navigate = useNavigate();
    const phone = useMediaQuery(PHONE);
    const { code } = useParams({ from: '/public/invite/$code' });
    const preview = useQuery(invitePreviewQuery(api, code));
    const me = useQuery(meQuery(api)).data;
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const here = `/invite/${code}`;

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
                subtitle={s.invalid}
                footer={
                    !phone && (
                        <Link to="/" className={linkClass}>
                            {s.goHome}
                        </Link>
                    )
                }
            >
                {phone && (
                    <div className="mt-auto">
                        <AuthButton onClick={() => void navigate({ to: '/' })}>
                            {s.goHome}
                        </AuthButton>
                    </div>
                )}
            </AuthCard>
        );
    }

    const { server, memberCount, onlineCount } = preview.data;
    const counts = (
        <span className="flex flex-wrap items-center gap-x-[1.5ch] text-dim">
            {onlineCount > 0 && (
                <span>
                    <span aria-hidden className="text-ok">
                        ●{' '}
                    </span>
                    {s.online(onlineCount)}
                </span>
            )}
            <span>{s.members(memberCount)}</span>
        </span>
    );
    const actions = me ? (
        <>
            <AuthButton primary onClick={() => void accept()} disabled={busy}>
                {busy ? s.joining : rich(s.join, { server: <Content>{server.name}</Content> })}
            </AuthButton>
            {phone && (
                <p className="text-center text-[0.9em] text-dim">
                    {rich(s.joiningAs, { name: <Content>{me.name}</Content> })}
                </p>
            )}
        </>
    ) : (
        <>
            <AuthButton
                primary
                onClick={() => void navigate({ to: '/sign-up', search: { redirect: here } })}
            >
                {s.createAccount}
            </AuthButton>
            <AuthButton
                onClick={() => void navigate({ to: '/sign-in', search: { redirect: here } })}
            >
                {s.signIn}
            </AuthButton>
        </>
    );

    if (phone)
        return (
            <div className="flex flex-1 flex-col">
                <div className="mt-6 flex flex-col items-center text-center">
                    <Avatar
                        name={server.name}
                        src={api.assetUrl(server.icon)}
                        size={80}
                        className="mb-3.5 text-[32px]"
                    />
                    <span className="text-dim">{s.invitedTo}</span>
                    <h1 className="petal-content mt-0.5 mb-1.5 text-[22px] leading-tight font-bold">
                        {server.name}
                    </h1>
                    {counts}
                </div>
                {error && (
                    <div className="mt-6">
                        <Notice tone="error">{error}</Notice>
                    </div>
                )}
                <div className="mt-auto flex flex-col gap-2.5 pt-6">{actions}</div>
            </div>
        );

    return (
        <AuthCard title={s.invited}>
            <div className="flex items-center gap-[2ch]">
                <Avatar name={server.name} src={api.assetUrl(server.icon)} size={48} />
                <div>
                    <div className="petal-content font-bold">{server.name}</div>
                    {counts}
                </div>
            </div>
            {error && <Notice tone="error">{error}</Notice>}
            <div className="flex flex-wrap items-center justify-end gap-x-[2ch] gap-y-2">
                {actions}
            </div>
        </AuthCard>
    );
}
