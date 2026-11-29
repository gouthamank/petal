import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Hash, Volume2 } from 'lucide-react';
import {
    normalizeChannelName,
    type Channel,
    type ChannelType,
    type ServerDetail,
} from '@petal/protocol';
import { Button, cn, Dialog, DialogFooter, Field, Input, Notice } from '@petal/ui';
import { sortChannels, upsertBy } from '../../../lib/channels';
import { errorMessage } from '../../../lib/errors';
import { keys } from '../../../lib/queries';
import { useServices } from '../../../lib/services';

export function CreateChannelDialog({
    open,
    onOpenChange,
    serverId,
    initialType,
}: {
    open: boolean;
    onOpenChange(open: boolean): void;
    serverId: string;
    initialType: ChannelType;
}) {
    const { api, queryClient } = useServices();
    const navigate = useNavigate();
    const [type, setType] = useState<ChannelType>(initialType);
    const [name, setName] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (open) {
            setType(initialType);
            setName('');
            setError(null);
        }
    }, [open, initialType]);

    const preview = normalizeChannelName(type, name);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            const channel = await api.post<Channel>(`/api/servers/${serverId}/channels`, {
                type,
                name,
            });
            queryClient.setQueryData<ServerDetail>(keys.server(serverId), (d) =>
                d
                    ? { ...d, channels: sortChannels(upsertBy(d.channels, channel, (c) => c.id)) }
                    : d,
            );
            onOpenChange(false);
            await navigate({
                to: '/servers/$serverId/$channelId',
                params: { serverId, channelId: channel.id },
            });
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    const option = (value: ChannelType, Icon: typeof Hash, label: string, text: string) => (
        <button
            type="button"
            onClick={() => setType(value)}
            aria-pressed={type === value}
            className={cn(
                'flex items-center gap-3 rounded-xl border p-3 text-left transition',
                type === value ? 'border-accent bg-accent-soft/50' : 'border-line hover:bg-bg',
            )}
        >
            <Icon size={18} className="text-muted" />
            <span>
                <span className="block text-sm font-medium">{label}</span>
                <span className="block text-xs text-muted">{text}</span>
            </span>
        </button>
    );

    return (
        <Dialog open={open} onOpenChange={onOpenChange} title="Create channel">
            <form onSubmit={submit} className="flex flex-col gap-4">
                {error && <Notice tone="error">{error}</Notice>}
                <div className="grid grid-cols-2 gap-2">
                    {option('text', Hash, 'Text', 'Messages and links')}
                    {option('voice', Volume2, 'Voice', 'Talk and share screens')}
                </div>
                <Field
                    label="Channel name"
                    hint={
                        type === 'text' && name && preview !== name
                            ? `Will be created as #${preview}`
                            : undefined
                    }
                >
                    <Input
                        autoFocus
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder={type === 'text' ? 'new-channel' : 'Hangout'}
                    />
                </Field>
                <DialogFooter>
                    <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                        Cancel
                    </Button>
                    <Button type="submit" disabled={busy || !preview}>
                        Create
                    </Button>
                </DialogFooter>
            </form>
        </Dialog>
    );
}
