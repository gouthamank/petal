import { useCallback, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { CreateInviteInput, Invite } from '@petal/protocol';
import { strings } from '@petal/strings';
import { Button, Choice, Dialog, Field, Notice, Spinner } from '@petal/ui';
import { errorMessage } from '#app/lib/errors';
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

    const copy = async () => {
        await navigator.clipboard.writeText(link);
        flash(s.copied, 'success');
    };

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
                    options={[
                        { value: '1', label: s.expiries['1'] },
                        { value: '24', label: s.expiries['24'] },
                        { value: '168', label: s.expiries['168'] },
                        { value: 'never', label: s.expiries.never },
                    ]}
                />
            </Field>
            <Field label={s.maxUses}>
                <Choice
                    label={s.maxUses}
                    value={uses}
                    onChange={setUses}
                    options={[
                        { value: 'unlimited', label: s.noLimit },
                        { value: '1', label: '1' },
                        { value: '5', label: '5' },
                        { value: '25', label: '25' },
                    ]}
                />
            </Field>
            <div>
                <Button onClick={() => void generate(expiry, uses)}>{s.regenerate}</Button>
            </div>
        </Dialog>
    );
}
