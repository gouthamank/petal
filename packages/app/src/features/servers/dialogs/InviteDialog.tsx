import { useCallback, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { CreateInviteInput, Invite } from '@petal/protocol';
import { Button, Choice, Dialog, Field, Notice, Spinner } from '@petal/ui';
import { errorMessage } from '../../../lib/errors';
import { configQuery } from '../../../lib/queries';
import { useServices } from '../../../lib/services';
import { flash } from '../../../lib/status';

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
        flash('invite link copied', 'success');
    };

    return (
        <Dialog
            open={open}
            onOpenChange={onOpenChange}
            title="invite people"
            description="anyone with this link can join."
        >
            {error && <Notice tone="error">{error}</Notice>}
            <div className="flex items-center gap-[1ch] rounded-box border border-line px-[1ch] py-1">
                {link ? (
                    <input
                        readOnly
                        aria-label="Invite link"
                        value={link}
                        onFocus={(e) => e.target.select()}
                        className="min-w-0 flex-1 bg-transparent text-accent outline-none"
                    />
                ) : (
                    <span className="flex-1 text-dim">
                        <Spinner /> generating…
                    </span>
                )}
                <Button variant="primary" onClick={() => void copy()} disabled={!link}>
                    copy
                </Button>
            </div>
            <Field label="expires after">
                <Choice
                    label="Expires after"
                    value={expiry}
                    onChange={setExpiry}
                    options={[
                        { value: '1', label: '1h' },
                        { value: '24', label: '1d' },
                        { value: '168', label: '7d' },
                        { value: 'never', label: 'never' },
                    ]}
                />
            </Field>
            <Field label="max uses">
                <Choice
                    label="Max uses"
                    value={uses}
                    onChange={setUses}
                    options={[
                        { value: 'unlimited', label: 'no limit' },
                        { value: '1', label: '1' },
                        { value: '5', label: '5' },
                        { value: '25', label: '25' },
                    ]}
                />
            </Field>
            <div>
                <Button onClick={() => void generate(expiry, uses)}>generate a new link</Button>
            </div>
        </Dialog>
    );
}
