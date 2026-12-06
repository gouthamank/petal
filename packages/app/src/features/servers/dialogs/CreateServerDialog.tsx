import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { parseInviteCode, type ServerSummary } from '@petal/protocol';
import { strings } from '@petal/strings';
import { Button, cn, Dialog, DialogFooter, Field, Input, Notice } from '@petal/ui';
import { upsertBy } from '#app/lib/channels';
import { errorMessage } from '#app/lib/errors';
import { configQuery, keys } from '#app/lib/queries';
import { Content, named, rich } from '#app/lib/rich';
import { useServices } from '#app/lib/services';
import { flash } from '#app/lib/status';
import { NO_KEYS, useMediaQuery } from '#app/lib/media';

export type CreateStep = 'choose' | 'create' | 'join';

const s = strings.servers.createServer;
const c = strings.common;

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
    const appUrl =
        useQuery({ ...configQuery(api), enabled: open && step === 'join' }).data?.appUrl ??
        window.location.origin;
    const [value, setValue] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [pick, setPick] = useState(0);
    // Without a keyboard there is nothing to arrow through, so the first row shouldn't look picked.
    const noKeys = useMediaQuery(NO_KEYS);

    useEffect(() => {
        if (open) {
            setStep(initialStep);
            setValue('');
            setError(null);
            setPick(0);
        }
    }, [open, initialStep]);

    const done = async (server: ServerSummary, message: string) => {
        queryClient.setQueryData<ServerSummary[]>(keys.servers, (list) =>
            list ? upsertBy(list, server, (s) => s.id) : [server],
        );
        onOpenChange(false);
        flash(named(message, { name: server.name }), 'success');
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
                    s.created,
                );
            } else {
                const code = parseInviteCode(value);
                if (!code) return setError(s.notInvite);
                await done(await api.post<ServerSummary>(`/api/invites/${code}/accept`), s.joined);
            }
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    const options: Array<{ step: CreateStep; label: string; hint: ReactNode }> = [
        {
            step: 'create',
            label: s.create,
            hint: rich(s.createHint, {
                text: <Content>#general</Content>,
                voice: <Content>♪ Lounge</Content>,
            }),
        },
        { step: 'join', label: s.join, hint: s.joinHint },
    ];

    return (
        <Dialog open={open} onOpenChange={onOpenChange} title={s.titles[step]}>
            {step === 'choose' ? (
                <ul
                    role="listbox"
                    aria-label={s.options}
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
                    {options.map((o, i) =>
                        noKeys ? (
                            <li
                                key={o.step}
                                role="option"
                                aria-selected={false}
                                onClick={() => setStep(o.step)}
                                className="flex min-h-14 cursor-default items-center gap-[2ch] border-b border-line px-[1ch] py-2 last:border-b-0 active:bg-select"
                            >
                                <span className="flex min-w-0 flex-1 flex-col">
                                    <span className="text-fg">{o.label}</span>
                                    <span className="text-dim">{o.hint}</span>
                                </span>
                                <span aria-hidden className="text-accent">
                                    ›
                                </span>
                            </li>
                        ) : (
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
                                <span aria-hidden className="w-[1ch] text-accent">
                                    {i === pick ? '›' : ''}
                                </span>
                                <span>{o.label}</span>
                                <span className="ml-auto text-dim">{o.hint}</span>
                            </li>
                        ),
                    )}
                </ul>
            ) : (
                <form onSubmit={submit} className="flex flex-col gap-4">
                    {error && <Notice tone="error">{error}</Notice>}
                    {step === 'create' ? (
                        <Field label={s.name}>
                            <Input
                                autoFocus
                                required
                                maxLength={48}
                                value={value}
                                onChange={(e) => setValue(e.target.value)}
                                placeholder={s.namePlaceholder}
                            />
                        </Field>
                    ) : (
                        <Field
                            label={s.inviteLink}
                            hint={rich(s.inviteHint, {
                                link: <Content>{`${appUrl}/invite/aBc12345`}</Content>,
                                code: <Content>aBc12345</Content>,
                            })}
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
                                <span aria-hidden>← </span>
                                {c.back}
                            </Button>
                        )}
                        <Button type="submit" variant="primary" disabled={busy || !value.trim()}>
                            {step === 'create' ? c.create : s.submitJoin}
                        </Button>
                    </DialogFooter>
                </form>
            )}
        </Dialog>
    );
}
