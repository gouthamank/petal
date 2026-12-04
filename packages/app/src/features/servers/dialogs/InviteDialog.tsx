import { useCallback, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { CreateInviteInput, Invite } from '@petal/protocol';
import { strings } from '@petal/strings';
import { Button, Choice, cn, Dialog, Field, Notice, Spinner } from '@petal/ui';
import { errorMessage } from '#app/lib/errors';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { configQuery } from '#app/lib/queries';
import { useServices } from '#app/lib/services';
import { flash } from '#app/lib/status';

const s = strings.servers.invite;

type Expiry = '1' | '24' | '168' | 'never';
type Uses = 'unlimited' | '1' | '5' | '25';

export function InviteDialog({
    open,
    onOpenChange,
    serverId,
}: {
    open: boolean;
    onOpenChange(open: boolean): void;
    serverId: string;
}) {
    const { api } = useServices();
    const config = useQuery(configQuery(api)).data;
    const [expiry, setExpiry] = useState<Expiry>('24');
    const [uses, setUses] = useState<Uses>('unlimited');
    const [invite, setInvite] = useState<Invite | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [editing, setEditing] = useState<'expiry' | 'uses' | null>(null);
    const phone = useMediaQuery(PHONE);

    const generate = useCallback(
        async (e: Expiry, u: Uses) => {
            setError(null);
            setInvite(null);
            try {
                const body: CreateInviteInput = {
                    expiresInHours: e === 'never' ? null : (Number(e) as 1 | 24 | 168),
                    maxUses: u === 'unlimited' ? null : Number(u),
                };
                setInvite(await api.post<Invite>(`/api/servers/${serverId}/invites`, body));
            } catch (err) {
                setError(errorMessage(err));
            }
        },
        [api, serverId],
    );

    useEffect(() => {
        if (open) {
            setExpiry('24');
            setUses('unlimited');
            void generate('24', 'unlimited');
        }
    }, [open, generate]);

    const link = invite && config ? `${config.appUrl}/invite/${invite.code}` : '';

    const canShare = typeof navigator.share === 'function';
    const share = async () => {
        try {
            await navigator.share({ title: s.shareText, url: link });
        } catch {
            // Closing the share sheet rejects; nothing to report.
        }
    };

    const copy = async () => {
        await navigator.clipboard.writeText(link);
        flash(s.copied, 'success');
    };

    const expiryOptions = [
        { value: '1' as const, label: s.expiries['1'] },
        { value: '24' as const, label: s.expiries['24'] },
        { value: '168' as const, label: s.expiries['168'] },
        { value: 'never' as const, label: s.expiries.never },
    ];
    const useOptions = [
        { value: 'unlimited' as const, label: s.noLimit },
        { value: '1' as const, label: '1' },
        { value: '5' as const, label: '5' },
        { value: '25' as const, label: '25' },
    ];

    if (phone) {
        const row = (key: 'expiry' | 'uses', label: string, value: string) => (
            <button
                type="button"
                aria-expanded={editing === key}
                onClick={() => setEditing(editing === key ? null : key)}
                className="flex min-h-[48px] w-full items-center gap-[1ch] px-[1.5ch] text-left outline-none hover:bg-bg-2 focus-visible:bg-select"
            >
                <span className="flex-1">{label}</span>
                <span className="text-dim">
                    {value}{' '}
                    <span
                        aria-hidden
                        className={cn(
                            'inline-block transition-transform',
                            editing === key && 'rotate-90',
                        )}
                    >
                        ›
                    </span>
                </span>
            </button>
        );
        return (
            <Dialog
                open={open}
                onOpenChange={onOpenChange}
                title={s.title}
                description={s.description}
            >
                {error && <Notice tone="error">{error}</Notice>}
                <div className="rounded-box border border-line px-[1.5ch] py-3 break-all text-accent">
                    {link || (
                        <span className="text-dim">
                            <Spinner /> {s.generating}
                        </span>
                    )}
                </div>
                <div className="petal-dialog-footer flex flex-col-reverse">
                    <Button onClick={() => void copy()} disabled={!link}>
                        {strings.common.copy}
                    </Button>
                    {canShare && (
                        <Button variant="primary" onClick={() => void share()} disabled={!link}>
                            {s.share}
                        </Button>
                    )}
                </div>
                <div className="flex flex-col divide-y divide-line rounded-box border border-line">
                    {row('expiry', s.expires, expiryOptions.find((o) => o.value === expiry)!.label)}
                    {editing === 'expiry' && (
                        <Choice
                            label={s.expires}
                            value={expiry}
                            onChange={setExpiry}
                            options={expiryOptions}
                        />
                    )}
                    {row('uses', s.maxUses, useOptions.find((o) => o.value === uses)!.label)}
                    {editing === 'uses' && (
                        <Choice
                            label={s.maxUses}
                            value={uses}
                            onChange={setUses}
                            options={useOptions}
                        />
                    )}
                </div>
                <div className="petal-dialog-footer flex">
                    <Button onClick={() => void generate(expiry, uses)}>{s.regenerate}</Button>
                </div>
            </Dialog>
        );
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange} title={s.title} description={s.description}>
            {error && <Notice tone="error">{error}</Notice>}
            <div className="flex items-center gap-[1ch] rounded-box border border-line px-[1ch] py-1">
                {link ? (
                    <input
                        readOnly
                        aria-label={s.link}
                        value={link}
                        onFocus={(e) => e.target.select()}
                        className="min-w-0 flex-1 bg-transparent text-accent outline-none"
                    />
                ) : (
                    <span className="flex-1 text-dim">
                        <Spinner /> {s.generating}
                    </span>
                )}
                <Button variant="primary" onClick={() => void copy()} disabled={!link}>
                    {strings.common.copy}
                </Button>
            </div>
            <Field label={s.expires}>
                <Choice
                    label={s.expires}
                    value={expiry}
                    onChange={setExpiry}
                    options={expiryOptions}
                />
            </Field>
            <Field label={s.maxUses}>
                <Choice label={s.maxUses} value={uses} onChange={setUses} options={useOptions} />
            </Field>
            <div>
                <Button onClick={() => void generate(expiry, uses)}>{s.regenerate}</Button>
            </div>
        </Dialog>
    );
}
