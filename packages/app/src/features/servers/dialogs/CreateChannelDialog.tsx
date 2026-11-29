import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
    normalizeChannelName,
    type Channel,
    type ChannelType,
    type ServerDetail,
} from '@petal/protocol';
import { Button, Choice, Dialog, DialogFooter, Field, Input, Notice } from '@petal/ui';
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

    return (
        <Dialog open={open} onOpenChange={onOpenChange} title="create channel">
            <form onSubmit={submit} className="flex flex-col gap-4">
                {error && <Notice tone="error">{error}</Notice>}
                <Choice
                    label="Channel type"
                    value={type}
                    onChange={setType}
                    options={[
                        { value: 'text', label: '# text' },
                        { value: 'voice', label: '♪ voice' },
                    ]}
                />
                <Field
                    label="channel name"
                    hint={
                        type === 'text' && name && preview !== name
                            ? `will be created as #${preview}`
                            : undefined
                    }
                >
                    <Input
                        autoFocus
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder={type === 'text' ? 'new-channel' : 'hangout'}
                    />
                </Field>
                <DialogFooter>
                    <Button variant="ghost" onClick={() => onOpenChange(false)}>
                        cancel
                    </Button>
                    <Button type="submit" variant="primary" disabled={busy || !preview}>
                        create
                    </Button>
                </DialogFooter>
            </form>
        </Dialog>
    );
}
