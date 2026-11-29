import { useCallback, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Copy } from 'lucide-react';
import type { CreateInviteInput, Invite } from '@petal/protocol';
import { Button, Dialog, Field, Input, Notice, Select } from '@petal/ui';
import { errorMessage } from '../../../lib/errors';
import { configQuery } from '../../../lib/queries';
import { useServices } from '../../../lib/services';

const expiryOptions = [
    { value: '1', label: '1 hour' },
    { value: '24', label: '1 day' },
    { value: '168', label: '7 days' },
    { value: 'never', label: 'Never' },
];
const usesOptions = ['unlimited', '1', '5', '10', '25'];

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
    const [expiry, setExpiry] = useState('24');
    const [uses, setUses] = useState('unlimited');
    const [invite, setInvite] = useState<Invite | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);

    const generate = useCallback(
        async (expiryValue: string, usesValue: string) => {
            setError(null);
            setCopied(false);
            try {
                const body: CreateInviteInput = {
                    expiresInHours:
                        expiryValue === 'never' ? null : (Number(expiryValue) as 1 | 24 | 168),
                    maxUses: usesValue === 'unlimited' ? null : Number(usesValue),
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
            setInvite(null);
            void generate('24', 'unlimited');
        }
    }, [open, generate]);

    const link = invite && config ? `${config.appUrl}/invite/${invite.code}` : '';

    const copy = async () => {
        await navigator.clipboard.writeText(link);
        setCopied(true);
    };

    return (
        <Dialog
            open={open}
            onOpenChange={onOpenChange}
            title="Invite people"
            description="Anyone with this link can join."
        >
            {error && <Notice tone="error">{error}</Notice>}
            <div className="flex gap-2">
                <Input readOnly value={link || 'Generating…'} onFocus={(e) => e.target.select()} />
                <Button onClick={() => void copy()} disabled={!link} className="shrink-0">
                    {copied ? <Check size={16} /> : <Copy size={16} />}
                    {copied ? 'Copied' : 'Copy'}
                </Button>
            </div>
            <div className="grid grid-cols-2 gap-3">
                <Field label="Expires after">
                    <Select value={expiry} onChange={(e) => setExpiry(e.target.value)}>
                        {expiryOptions.map((o) => (
                            <option key={o.value} value={o.value}>
                                {o.label}
                            </option>
                        ))}
                    </Select>
                </Field>
                <Field label="Max uses">
                    <Select value={uses} onChange={(e) => setUses(e.target.value)}>
                        {usesOptions.map((o) => (
                            <option key={o} value={o}>
                                {o === 'unlimited' ? 'No limit' : `${o} use${o === '1' ? '' : 's'}`}
                            </option>
                        ))}
                    </Select>
                </Field>
            </div>
            <Button variant="quiet" onClick={() => void generate(expiry, uses)}>
                Generate a new link
            </Button>
        </Dialog>
    );
}
