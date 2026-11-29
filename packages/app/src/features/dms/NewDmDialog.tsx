import { useEffect, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { GROUP_DM_MAX } from '@petal/protocol';
import { Button, Check, Dialog, DialogFooter, Field, Input, Spinner } from '@petal/ui';
import { contactsQuery } from '../../lib/dms';
import { useServices } from '../../lib/services';
import { openDm } from './openDm';
import { PresenceGlyph } from './PresenceGlyph';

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
    const list = (contacts.data ?? []).filter((c) => c.name.toLowerCase().includes(q));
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
            title="new message"
            description={`message anyone who shares a server with you. up to ${GROUP_DM_MAX - 1} people.`}
        >
            <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
                <Field label="find">
                    <Input
                        autoFocus
                        value={filter}
                        placeholder="name"
                        onChange={(e) => setFilter(e.target.value)}
                    />
                </Field>
                <div
                    className="flex max-h-[30vh] flex-col overflow-y-auto"
                    role="group"
                    aria-label="People"
                >
                    {contacts.isLoading ? (
                        <span className="text-dim">
                            <Spinner /> loading people…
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
                                        {c.name}
                                    </Check>
                                    <PresenceGlyph userId={c.userId} />
                                </div>
                            );
                        })
                    ) : (
                        <span className="text-dim">
                            {contacts.data?.length
                                ? 'nobody matches.'
                                : 'join a server to find people.'}
                        </span>
                    )}
                </div>
                {picked.length > 1 && (
                    <Field label="group name" hint="optional">
                        <Input
                            value={name}
                            maxLength={48}
                            onChange={(e) => setName(e.target.value)}
                        />
                    </Field>
                )}
                <DialogFooter>
                    <Button type="submit" variant="primary" disabled={busy || !picked.length}>
                        {picked.length > 1 ? `start group (${picked.length + 1})` : 'message'}
                    </Button>
                </DialogFooter>
            </form>
        </Dialog>
    );
}
