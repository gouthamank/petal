import { useEffect, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { GROUP_DM_MAX } from '@petal/protocol';
import { strings } from '@petal/strings';
import { Button, Check, Dialog, DialogFooter, Field, Input, Spinner } from '@petal/ui';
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
                                    <Check
                                        checked={on}
                                        onChange={(next) =>
                                            setPicked((p) =>
                                                next
                                                    ? full
                                                        ? p
                                                        : [...p, c.userId]
                                                    : p.filter((id) => id !== c.userId),
                                            )
                                        }
                                    >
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
