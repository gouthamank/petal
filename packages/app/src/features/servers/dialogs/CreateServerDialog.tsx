import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { ArrowRight, Link2, Sparkles } from 'lucide-react';
import { parseInviteCode, type ServerSummary } from '@petal/protocol';
import { Button, Dialog, DialogFooter, Field, Input, Notice } from '@petal/ui';
import { upsertBy } from '../../../lib/channels';
import { errorMessage } from '../../../lib/errors';
import { keys } from '../../../lib/queries';
import { useServices } from '../../../lib/services';

export type CreateStep = 'choose' | 'create' | 'join';

const titles: Record<CreateStep, string> = {
    choose: 'Add a server',
    create: 'Create a server',
    join: 'Join a server',
};

export function CreateServerDialog({
    open,
    onOpenChange,
    initialStep = 'choose',
}: {
    open: boolean;
    onOpenChange(open: boolean): void;
    initialStep?: CreateStep;
}) {
    const { api, queryClient } = useServices();
    const navigate = useNavigate();
    const [step, setStep] = useState<CreateStep>(initialStep);
    const [value, setValue] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (open) {
            setStep(initialStep);
            setValue('');
            setError(null);
        }
    }, [open, initialStep]);

    const done = async (server: ServerSummary) => {
        queryClient.setQueryData<ServerSummary[]>(keys.servers, (list) =>
            list ? upsertBy(list, server, (s) => s.id) : [server],
        );
        onOpenChange(false);
        await navigate({ to: '/servers/$serverId', params: { serverId: server.id } });
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            if (step === 'create') {
                await done(await api.post<ServerSummary>('/api/servers', { name: value }));
            } else {
                const code = parseInviteCode(value);
                if (!code) throw new Error('That does not look like an invite link.');
                await done(await api.post<ServerSummary>(`/api/invites/${code}/accept`));
            }
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    const choice = (target: CreateStep, icon: React.ReactNode, title: string, text: string) => (
        <button
            type="button"
            onClick={() => setStep(target)}
            className="flex items-center gap-3 rounded-xl border border-line p-4 text-left transition hover:border-accent/60 hover:bg-bg"
        >
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-soft text-accent">
                {icon}
            </span>
            <span className="flex-1">
                <span className="block font-medium">{title}</span>
                <span className="block text-sm text-muted">{text}</span>
            </span>
            <ArrowRight size={16} className="text-muted" />
        </button>
    );

    return (
        <Dialog open={open} onOpenChange={onOpenChange} title={titles[step]}>
            {step === 'choose' ? (
                <div className="flex flex-col gap-3">
                    {choice(
                        'create',
                        <Sparkles size={18} />,
                        'Create my own',
                        'Start fresh with a text and a voice channel',
                    )}
                    {choice(
                        'join',
                        <Link2 size={18} />,
                        'Join with an invite',
                        'Paste a link someone shared with you',
                    )}
                </div>
            ) : (
                <form onSubmit={submit} className="flex flex-col gap-4">
                    {error && <Notice tone="error">{error}</Notice>}
                    {step === 'create' ? (
                        <Field label="Server name">
                            <Input
                                autoFocus
                                required
                                maxLength={48}
                                value={value}
                                onChange={(e) => setValue(e.target.value)}
                                placeholder="Weekend Club"
                            />
                        </Field>
                    ) : (
                        <Field
                            label="Invite link"
                            hint="e.g. https://petal.app/invite/aBc12345 or aBc12345"
                        >
                            <Input
                                autoFocus
                                required
                                value={value}
                                onChange={(e) => setValue(e.target.value)}
                            />
                        </Field>
                    )}
                    <DialogFooter>
                        {initialStep === 'choose' && (
                            <Button type="button" variant="ghost" onClick={() => setStep('choose')}>
                                Back
                            </Button>
                        )}
                        <Button type="submit" disabled={busy || !value.trim()}>
                            {step === 'create' ? 'Create' : 'Join'}
                        </Button>
                    </DialogFooter>
                </form>
            )}
        </Dialog>
    );
}
