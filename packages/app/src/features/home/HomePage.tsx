import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { Button, PetalMark } from '@petal/ui';
import { serversQuery } from '../../lib/queries';
import { useServices } from '../../lib/services';
import { CreateServerDialog, type CreateStep } from '../servers/dialogs/CreateServerDialog';
import { ServerIcon } from '../shell/ServerIcon';
import { useMe } from '../shell/useMe';

export function HomePage() {
    const { api } = useServices();
    const me = useMe();
    const servers = useSuspenseQuery(serversQuery(api)).data;
    const [step, setStep] = useState<CreateStep | null>(null);

    return (
        <div className="mx-auto flex max-w-2xl flex-col gap-10 px-8 py-16">
            <div className="flex flex-col items-start gap-4">
                <PetalMark size={48} />
                <div>
                    <h1 className="text-3xl font-semibold tracking-tight">Hi, {me.name}</h1>
                    <p className="mt-1 text-muted">
                        {servers.length
                            ? 'Pick a server on the left, or start something new.'
                            : 'Create a server for your people, or join one with an invite.'}
                    </p>
                </div>
                <div className="flex gap-2">
                    <Button onClick={() => setStep('create')}>Create a server</Button>
                    <Button variant="quiet" onClick={() => setStep('join')}>
                        Join with an invite
                    </Button>
                </div>
            </div>

            {servers.length > 0 && (
                <section className="flex flex-col gap-3">
                    <h2 className="text-xs font-semibold tracking-wide text-muted uppercase">
                        Your servers
                    </h2>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {servers.map((s) => (
                            <Link
                                key={s.id}
                                to="/servers/$serverId"
                                params={{ serverId: s.id }}
                                className="flex items-center gap-3 rounded-xl border border-line p-3 transition hover:border-accent/50 hover:bg-bg"
                            >
                                <ServerIcon
                                    name={s.name}
                                    icon={s.icon}
                                    size={40}
                                    className="rounded-xl bg-surface-2"
                                />
                                <div className="min-w-0">
                                    <div className="truncate font-medium">{s.name}</div>
                                    <div className="text-xs text-muted capitalize">{s.role}</div>
                                </div>
                            </Link>
                        ))}
                    </div>
                </section>
            )}

            <CreateServerDialog
                open={step !== null}
                initialStep={step ?? 'choose'}
                onOpenChange={(open) => !open && setStep(null)}
            />
        </div>
    );
}
