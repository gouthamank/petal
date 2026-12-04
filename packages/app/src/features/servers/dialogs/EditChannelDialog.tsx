import { useState, type FormEvent } from 'react';
import type { Channel, ServerDetail } from '@petal/protocol';
import { strings } from '@petal/strings';
import { Box, Button, Dialog, Field, Input, Notice, Tabs } from '@petal/ui';
import { sortChannels, upsertBy } from '#app/lib/channels';
import { errorMessage } from '#app/lib/errors';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { keys } from '#app/lib/queries';
import { Content, rich } from '#app/lib/rich';
import { useServices } from '#app/lib/services';
import { usePermissions } from '#app/features/servers/useServer';
import { ChannelPermissionsTab } from './ChannelPermissionsTab';
import { PageBody, PageHeader, PhoneScreen, Segments } from './phone';
import { useUnsaved, useUnsavedEdit } from './unsaved';

const s = strings.servers.editChannel;
const c = strings.common;
const p = strings.servers.channelPermissions;

type Tab = 'overview' | 'permissions';

export function EditChannelDialog({
    open,
    onOpenChange,
    channel: opened,
    onEditRoles,
    initial = 'overview',
}: {
    open: boolean;
    onOpenChange(open: boolean): void;
    channel: Channel;
    onEditRoles?(): void;
    initial?: Tab | 'delete';
}) {
    const channel = usePermissions().detail.channels.find((x) => x.id === opened.id) ?? opened;
    const [tab, setTab] = useState<Tab>(initial === 'delete' ? 'overview' : initial);
    const tabs = (['overview', 'permissions'] as Tab[]).map((value) => ({
        value,
        label: p.tabs[value],
    }));
    const unsaved = useUnsaved();
    const phone = useMediaQuery(PHONE);
    const close = () => unsaved.guard(() => onOpenChange(false));
    const label = (
        <Content>
            {channel.type === 'text' ? '#' : '♪ '}
            {channel.name}
        </Content>
    );
    const body =
        tab === 'permissions' ? (
            <ChannelPermissionsTab
                channel={channel}
                onEditRoles={onEditRoles && (() => unsaved.guard(onEditRoles))}
            />
        ) : (
            <OverviewTab
                channel={channel}
                deleting={initial === 'delete'}
                onDeleted={() => onOpenChange(false)}
            />
        );

    if (phone)
        return (
            <PhoneScreen
                open={open}
                onClose={close}
                title={s.phoneSubtitle}
                footer={unsaved.footer}
            >
                <PageHeader
                    title={label}
                    subtitle={s.phoneSubtitle}
                    onBack={close}
                    backLabel={c.close}
                />
                <div className="shrink-0 px-[2ch] pt-3">
                    <Segments<Tab>
                        label={s.phoneSubtitle}
                        value={tab}
                        onChange={(next) => unsaved.guard(() => setTab(next))}
                        options={tabs}
                    />
                </div>
                <unsaved.Provider value={unsaved.value}>
                    <PageBody key={tab}>{body}</PageBody>
                </unsaved.Provider>
            </PhoneScreen>
        );

    return (
        <Dialog
            open={open}
            onOpenChange={(next) =>
                next ? onOpenChange(true) : unsaved.guard(() => onOpenChange(false))
            }
            className={tab === 'permissions' ? 'max-w-[96ch]' : undefined}
            title={rich(s.title, { channel: label })}
            footer={unsaved.footer}
        >
            <unsaved.Provider value={unsaved.value}>
                <Tabs<Tab>
                    value={tab}
                    onChange={(next) => unsaved.guard(() => setTab(next))}
                    tabs={tabs}
                />
                {body}
            </unsaved.Provider>
        </Dialog>
    );
}

function OverviewTab({
    channel,
    deleting,
    onDeleted,
}: {
    channel: Channel;
    deleting: boolean;
    onDeleted(): void;
}) {
    const { api, queryClient } = useServices();
    const [name, setName] = useState(channel.name);
    const [topic, setTopic] = useState(channel.topic ?? '');
    const [confirmDelete, setConfirmDelete] = useState(deleting);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const text = channel.type === 'text';

    const setChannels = (fn: (channels: Channel[]) => Channel[]) =>
        queryClient.setQueryData<ServerDetail>(keys.server(channel.serverId), (d) =>
            d ? { ...d, channels: fn(d.channels) } : d,
        );

    const unsaved = useUnsavedEdit({
        dirty: name !== channel.name || (text && topic !== (channel.topic ?? '')),
        save: async () => {
            const updated = await api.patch<Channel>(`/api/channels/${channel.id}`, {
                name,
                ...(text && { topic: topic || null }),
            });
            setChannels((list) => sortChannels(upsertBy(list, updated, (x) => x.id)));
            setName(updated.name);
            setTopic(updated.topic ?? '');
        },
        reset: () => {
            setName(channel.name);
            setTopic(channel.topic ?? '');
        },
    });

    const save = (e: FormEvent) => {
        e.preventDefault();
        if (name.trim()) void unsaved.save();
    };

    const remove = async () => {
        setBusy(true);
        setError(null);
        try {
            await api.delete(`/api/channels/${channel.id}`);
            setChannels((list) => list.filter((x) => x.id !== channel.id));
            onDeleted();
        } catch (err) {
            setError(errorMessage(err));
            setBusy(false);
        }
    };

    return (
        <>
            <form onSubmit={save} className="flex flex-col gap-4">
                {error && <Notice tone="error">{error}</Notice>}
                <Field label={s.name}>
                    <Input required value={name} onChange={(e) => setName(e.target.value)} />
                </Field>
                {text && (
                    <Field label={s.topic} hint={s.topicHint}>
                        <Input
                            maxLength={256}
                            value={topic}
                            onChange={(e) => setTopic(e.target.value)}
                        />
                    </Field>
                )}
                <button type="submit" aria-hidden tabIndex={-1} className="sr-only" />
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
        </>
    );
}
