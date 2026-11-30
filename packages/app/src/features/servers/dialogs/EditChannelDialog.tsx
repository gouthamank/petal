import { useState, type FormEvent } from 'react';
import type { Channel, ServerDetail } from '@petal/protocol';
import { strings } from '@petal/strings';
import { Box, Button, Dialog, DialogFooter, Field, Input, Notice } from '@petal/ui';
import { sortChannels, upsertBy } from '#app/lib/channels';
import { errorMessage } from '#app/lib/errors';
import { keys } from '#app/lib/queries';
import { Content, rich } from '#app/lib/rich';
import { useServices } from '#app/lib/services';

const s = strings.servers.editChannel;
const c = strings.common;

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
            title={rich(s.title, {
                channel: (
                    <Content>
                        {channel.type === 'text' ? '#' : '♪ '}
                        {channel.name}
                    </Content>
                ),
            })}
        >
            <form onSubmit={save} className="flex flex-col gap-4">
                {error && <Notice tone="error">{error}</Notice>}
                <Field label={s.name}>
                    <Input required value={name} onChange={(e) => setName(e.target.value)} />
                </Field>
                {channel.type === 'text' && (
                    <Field label={s.topic} hint={s.topicHint}>
                        <Input
                            maxLength={256}
                            value={topic}
                            onChange={(e) => setTopic(e.target.value)}
                        />
                    </Field>
                )}
                <DialogFooter>
                    <Button variant="ghost" onClick={() => onOpenChange(false)}>
                        {c.cancel}
                    </Button>
                    <Button type="submit" variant="primary" disabled={busy}>
                        {c.save}
                    </Button>
                </DialogFooter>
            </form>
            <Box
                title={<span className="text-err">{s.danger}</span>}
                className="flex items-center justify-between gap-[2ch]"
            >
                <span>{confirmDelete ? s.confirmDelete : s.deleteChannel}</span>
                {confirmDelete ? (
                    <span className="flex gap-[2ch]">
                        <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
                            {s.keep}
                        </Button>
                        <Button variant="danger" disabled={busy} onClick={() => void remove()}>
                            {c.delete}
                        </Button>
                    </span>
                ) : (
                    <Button variant="danger" onClick={() => setConfirmDelete(true)}>
                        {c.delete}
                    </Button>
                )}
            </Box>
        </Dialog>
    );
}
