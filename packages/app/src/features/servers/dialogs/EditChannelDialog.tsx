import { useState, type FormEvent } from 'react';
import type { Channel, ServerDetail } from '@petal/protocol';
import { Box, Button, Dialog, DialogFooter, Field, Input, Notice } from '@petal/ui';
import { sortChannels, upsertBy } from '../../../lib/channels';
import { errorMessage } from '../../../lib/errors';
import { keys } from '../../../lib/queries';
import { useServices } from '../../../lib/services';

export function EditChannelDialog({
    open,
    onOpenChange,
    channel,
}: {
    open: boolean;
    onOpenChange(open: boolean): void;
    channel: Channel;
}) {
    const { api, queryClient } = useServices();
    const [name, setName] = useState(channel.name);
    const [topic, setTopic] = useState(channel.topic ?? '');
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const run = async (fn: () => Promise<void>) => {
        setBusy(true);
        setError(null);
        try {
            await fn();
            onOpenChange(false);
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    const save = (e: FormEvent) => {
        e.preventDefault();
        void run(async () => {
            const updated = await api.patch<Channel>(`/api/channels/${channel.id}`, {
                name,
                ...(channel.type === 'text' && { topic: topic || null }),
            });
            queryClient.setQueryData<ServerDetail>(keys.server(channel.serverId), (d) =>
                d
                    ? { ...d, channels: sortChannels(upsertBy(d.channels, updated, (c) => c.id)) }
                    : d,
            );
        });
    };

    const remove = () =>
        run(async () => {
            await api.delete(`/api/channels/${channel.id}`);
            queryClient.setQueryData<ServerDetail>(keys.server(channel.serverId), (d) =>
                d ? { ...d, channels: d.channels.filter((c) => c.id !== channel.id) } : d,
            );
        });

    return (
        <Dialog
            open={open}
            onOpenChange={onOpenChange}
            title={`edit ${channel.type === 'text' ? '#' : '♪ '}${channel.name}`}
        >
            <form onSubmit={save} className="flex flex-col gap-4">
                {error && <Notice tone="error">{error}</Notice>}
                <Field label="channel name">
                    <Input required value={name} onChange={(e) => setName(e.target.value)} />
                </Field>
                {channel.type === 'text' && (
                    <Field label="topic" hint="shown in the channel header">
                        <Input
                            maxLength={256}
                            value={topic}
                            onChange={(e) => setTopic(e.target.value)}
                        />
                    </Field>
                )}
                <DialogFooter>
                    <Button variant="ghost" onClick={() => onOpenChange(false)}>
                        cancel
                    </Button>
                    <Button type="submit" variant="primary" disabled={busy}>
                        save
                    </Button>
                </DialogFooter>
            </form>
            <Box
                title={<span className="text-err">danger</span>}
                className="flex items-center justify-between gap-[2ch]"
            >
                <span>{confirmDelete ? 'delete for everyone?' : 'delete this channel'}</span>
                {confirmDelete ? (
                    <span className="flex gap-[2ch]">
                        <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
                            keep
                        </Button>
                        <Button variant="danger" disabled={busy} onClick={() => void remove()}>
                            delete
                        </Button>
                    </span>
                ) : (
                    <Button variant="danger" onClick={() => setConfirmDelete(true)}>
                        delete
                    </Button>
                )}
            </Box>
        </Dialog>
    );
}
