import { useEffect, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { GROUP_DM_MAX } from '@petal/protocol';
import { strings } from '@petal/strings';
import {
    Avatar,
    Button,
    Check,
    Dialog,
    DialogFooter,
    Field,
    Icon,
    Input,
    Spinner,
} from '@petal/ui';
import { PageHeader, PhoneScreen } from '#app/features/servers/dialogs/phone';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { contactsQuery } from '#app/lib/dms';
import { Content } from '#app/lib/rich';
import { useServices } from '#app/lib/services';
import { openDm } from './openDm';
import { PresenceGlyph } from './PresenceGlyph';

const s = strings.dms.newDm;

export function NewDmDialog({
    open,
    onOpenChange,
}: {
    open: boolean;
    onOpenChange(open: boolean): void;
}) {
    const services = useServices();
    const router = useRouter();
    const contacts = useQuery({ ...contactsQuery(services.api), enabled: open });
    const [filter, setFilter] = useState('');
    const [picked, setPicked] = useState<string[]>([]);
    const [name, setName] = useState('');
    const [busy, setBusy] = useState(false);
    const phone = useMediaQuery(PHONE);

    useEffect(() => {
        if (open) {
            setFilter('');
            setPicked([]);
            setName('');
        }
    }, [open]);

    const q = filter.trim().toLowerCase();
    const list = (contacts.data ?? []).filter(
        (c) => c.name.toLowerCase().includes(q) || c.username.includes(q.replace(/^@/, '')),
    );
    const full = picked.length >= GROUP_DM_MAX - 1;

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!picked.length) return;
        setBusy(true);
        const done = await openDm(
            services,
            router,
            picked,
            picked.length > 1 ? name.trim() : undefined,
        );
        setBusy(false);
        if (done) onOpenChange(false);
    };

    const toggle = (userId: string, next: boolean) =>
        setPicked((p) => (next ? (full ? p : [...p, userId]) : p.filter((id) => id !== userId)));
    const nameOf = (userId: string) => contacts.data?.find((c) => c.userId === userId)?.name ?? '';

    if (phone)
        return (
            <PhoneScreen
                open={open}
                onClose={() => onOpenChange(false)}
                title={s.title}
                footer={
                    <div className="border-t border-line px-[2ch] py-2.5">
                        <button
                            type="submit"
                            form="new-dm"
                            disabled={busy || !picked.length}
                            className="min-h-[48px] w-full rounded-box bg-accent font-bold text-accent-ink outline-none hover:brightness-110 focus-visible:ring-2 focus-visible:ring-fg disabled:opacity-50"
                        >
                            {picked.length > 1 ? s.startGroup(picked.length + 1) : s.message}
                        </button>
                    </div>
                }
            >
                <PageHeader
                    title={s.title}
                    onBack={() => onOpenChange(false)}
                    backLabel={strings.common.close}
                />
                <form
                    id="new-dm"
                    onSubmit={(e) => void submit(e)}
                    className="flex min-h-0 flex-1 animate-view-in flex-col gap-4 overflow-y-auto px-[2ch] py-4"
                >
                    <p className="text-dim">{s.description(GROUP_DM_MAX - 1)}</p>
                    {picked.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                            {picked.map((id) => (
                                <button
                                    key={id}
                                    type="button"
                                    onClick={() => toggle(id, false)}
                                    aria-label={s.remove(nameOf(id))}
                                    className="petal-content min-h-[32px] rounded-full border border-accent px-[1.5ch] text-accent outline-none focus-visible:bg-select"
                                >
                                    {nameOf(id)} <Icon name="cross" />
                                </button>
                            ))}
                        </div>
                    )}
                    <Field label={s.find}>
                        <Input
                            autoFocus
                            value={filter}
                            placeholder={s.placeholder}
                            onChange={(e) => setFilter(e.target.value)}
                        />
                    </Field>
                    <div
                        className={
                            phone
                                ? 'flex flex-col gap-2'
                                : 'flex max-h-[30vh] flex-col overflow-y-auto'
                        }
                        role="group"
                        aria-label={s.people}
                    >
                        {contacts.isLoading ? (
                            <span className="text-dim">
                                <Spinner /> {s.loading}
                            </span>
                        ) : list.length ? (
                            list.map((c) => {
                                const on = picked.includes(c.userId);
                                return (
                                    <div key={c.userId} className="flex items-center gap-[1ch]">
                                        <Check
                                            checked={on}
                                            onChange={(next) => toggle(c.userId, next)}
                                        >
                                            {phone && (
                                                <Avatar
                                                    name={c.name}
                                                    src={services.api.assetUrl(c.image)}
                                                    size={28}
                                                    className="mr-[1ch] inline-grid align-middle"
                                                />
                                            )}
                                            <Content>{c.name}</Content>{' '}
                                            <span className="petal-content text-dim">
                                                @{c.username}
                                            </span>
                                        </Check>
                                        <PresenceGlyph userId={c.userId} />
                                    </div>
                                );
                            })
                        ) : (
                            <span className="text-dim">
                                {contacts.data?.length ? s.noMatch : s.noContacts}
                            </span>
                        )}
                    </div>
                    {picked.length > 1 && (
                        <Field label={s.groupName} hint={s.optional}>
                            <Input
                                value={name}
                                maxLength={48}
                                onChange={(e) => setName(e.target.value)}
                            />
                        </Field>
                    )}
                </form>
            </PhoneScreen>
        );

    return (
        <Dialog
            open={open}
            onOpenChange={onOpenChange}
            title={s.title}
            description={s.description(GROUP_DM_MAX - 1)}
        >
            <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
                <Field label={s.find}>
                    <Input
                        autoFocus
                        value={filter}
                        placeholder={s.placeholder}
                        onChange={(e) => setFilter(e.target.value)}
                    />
                </Field>
                <div
                    className="flex max-h-[30vh] flex-col overflow-y-auto"
                    role="group"
                    aria-label={s.people}
                >
                    {contacts.isLoading ? (
                        <span className="text-dim">
                            <Spinner /> {s.loading}
                        </span>
                    ) : list.length ? (
                        list.map((c) => {
                            const on = picked.includes(c.userId);
                            return (
                                <div key={c.userId} className="flex items-center gap-[1ch]">
                                    <Check checked={on} onChange={(next) => toggle(c.userId, next)}>
                                        <Content>{c.name}</Content>{' '}
                                        <span className="petal-content text-dim">
                                            @{c.username}
                                        </span>
                                    </Check>
                                    <PresenceGlyph userId={c.userId} />
                                </div>
                            );
                        })
                    ) : (
                        <span className="text-dim">
                            {contacts.data?.length ? s.noMatch : s.noContacts}
                        </span>
                    )}
                </div>
                {picked.length > 1 && (
                    <Field label={s.groupName} hint={s.optional}>
                        <Input
                            value={name}
                            maxLength={48}
                            onChange={(e) => setName(e.target.value)}
                        />
                    </Field>
                )}
                <DialogFooter>
                    <Button type="submit" variant="primary" disabled={busy || !picked.length}>
                        {picked.length > 1 ? s.startGroup(picked.length + 1) : s.message}
                    </Button>
                </DialogFooter>
            </form>
        </Dialog>
    );
}
