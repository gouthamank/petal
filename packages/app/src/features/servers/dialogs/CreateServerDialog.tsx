import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { parseInviteCode, type ServerSummary } from '@petal/protocol';
import { Button, cn, Dialog, DialogFooter, Field, Input, Notice } from '@petal/ui';
import { upsertBy } from '../../../lib/channels';
import { errorMessage } from '../../../lib/errors';
import { keys } from '../../../lib/queries';
import { useServices } from '../../../lib/services';
import { flash } from '../../../lib/status';

export type CreateStep = 'choose' | 'create' | 'join';

const titles: Record<CreateStep, string> = {
    choose: 'add a server',
    create: 'create a server',
    join: 'join a server',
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
    const [pick, setPick] = useState(0);

    useEffect(() => {
        if (open) {
            setStep(initialStep);
            setValue('');
            setError(null);
            setPick(0);
        }
    }, [open, initialStep]);

    const done = async (server: ServerSummary, verb: string) => {
        queryClient.setQueryData<ServerSummary[]>(keys.servers, (list) =>
            list ? upsertBy(list, server, (s) => s.id) : [server],
        );
        onOpenChange(false);
        flash(`${verb} ${server.name}`, 'success');
        await navigate({ to: '/servers/$serverId', params: { serverId: server.id } });
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            if (step === 'create') {
                await done(
                    await api.post<ServerSummary>('/api/servers', { name: value }),
                    'created',
                );
            } else {
                const code = parseInviteCode(value);
                if (!code) throw new Error('that does not look like an invite link.');
                await done(await api.post<ServerSummary>(`/api/invites/${code}/accept`), 'joined');
            }
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    const options: Array<{ step: CreateStep; label: string; hint: string }> = [
        { step: 'create', label: 'create my own', hint: 'starts with #general and ♪ Lounge' },
        { step: 'join', label: 'join with an invite', hint: 'paste a link someone shared' },
    ];

    return (
        <Dialog open={open} onOpenChange={onOpenChange} title={titles[step]}>
            {step === 'choose' ? (
                <ul
                    role="listbox"
                    aria-label="Add a server"
                    tabIndex={0}
                    autoFocus
                    className="outline-none"
                    onKeyDown={(e) => {
                        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                            e.preventDefault();
                            setPick((p) => (p + 1) % options.length);
                        } else if (e.key === 'Enter') {
                            e.preventDefault();
                            setStep(options[pick]!.step);
                        }
                    }}
                >
                    {options.map((o, i) => (
                        <li
                            key={o.step}
                            role="option"
                            aria-selected={i === pick}
                            onMouseEnter={() => setPick(i)}
                            onClick={() => setStep(o.step)}
                            className={cn(
                                'flex cursor-default gap-[1ch] px-[1ch]',
                                i === pick && 'bg-select',
                            )}
                        >
                            <span className="w-[1ch] text-accent">{i === pick ? '›' : ''}</span>
                            <span>{o.label}</span>
                            <span className="ml-auto text-dim">{o.hint}</span>
                        </li>
                    ))}
                </ul>
            ) : (
                <form onSubmit={submit} className="flex flex-col gap-4">
                    {error && <Notice tone="error">{error}</Notice>}
                    {step === 'create' ? (
                        <Field label="server name">
                            <Input
                                autoFocus
                                required
                                maxLength={48}
                                value={value}
                                onChange={(e) => setValue(e.target.value)}
                                placeholder="weekend club"
                            />
                        </Field>
                    ) : (
                        <Field
                            label="invite link"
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
                            <Button variant="ghost" onClick={() => setStep('choose')}>
                                ← back
                            </Button>
                        )}
                        <Button type="submit" variant="primary" disabled={busy || !value.trim()}>
                            {step === 'create' ? 'create' : 'join'}
                        </Button>
                    </DialogFooter>
                </form>
            )}
        </Dialog>
    );
}
