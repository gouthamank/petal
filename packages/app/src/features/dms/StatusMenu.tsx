import { useEffect, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { presenceGlyph, STATUS_TEXT_MAX, type Me, type SelectableStatus } from '@petal/protocol';
import {
    Avatar,
    Button,
    cn,
    Dialog,
    DialogFooter,
    Field,
    Input,
    Menu,
    MenuContent,
    MenuItem,
    MenuSeparator,
    MenuTrigger,
} from '@petal/ui';
import { presenceTone } from '#app/lib/presence';
import { keys } from '#app/lib/queries';
import { useRealtime } from '#app/lib/realtime';
import { useServices } from '#app/lib/services';
import { flash } from '#app/lib/status';
import { useMe } from '#app/features/shell/useMe';

const options: Array<{ status: SelectableStatus; label: string; hint: string }> = [
    { status: 'online', label: 'online', hint: '' },
    { status: 'idle', label: 'idle', hint: '' },
    { status: 'dnd', label: 'do not disturb', hint: 'mutes alerts' },
    { status: 'invisible', label: 'invisible', hint: 'appear offline' },
];

const shown = (s: SelectableStatus) => (s === 'invisible' ? 'offline' : s);

export function StatusMenu() {
    const { api } = useServices();
    const { socket } = useRealtime();
    const qc = useQueryClient();
    const navigate = useNavigate();
    const me = useMe();
    const [editing, setEditing] = useState(false);
    const [text, setText] = useState('');

    useEffect(() => {
        if (editing) setText(me.statusText ?? '');
    }, [editing, me.statusText]);

    const set = async (next: { status: SelectableStatus; text?: string | null }) => {
        if (!socket) return flash('not connected', 'error');
        const res = await socket.emitWithAck('presence:set', next);
        if (!res.ok) return flash(res.error.message.toLowerCase(), 'error');
        qc.setQueryData<Me | null>(keys.me, (m) =>
            m ? { ...m, status: res.data.status, statusText: res.data.text } : m,
        );
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        void set({ status: me.status, text: text.trim() || null });
        setEditing(false);
    };

    const tone = presenceTone[shown(me.status)];
    return (
        <>
            <Menu>
                <MenuTrigger asChild>
                    <button
                        type="button"
                        aria-label="Status and settings"
                        className="flex max-w-[40ch] items-center gap-[1ch] border-l border-line px-[1ch] text-left outline-none hover:bg-bg-2 focus-visible:bg-select data-[state=open]:bg-select"
                    >
                        <span className={tone}>{presenceGlyph[shown(me.status)]}</span>
                        <Avatar
                            name={me.name}
                            src={api.assetUrl(me.image)}
                            size={14}
                            className="-translate-y-px"
                        />
                        <span className="text-accent">{me.name}</span>
                        <span className="min-w-0 truncate text-dim">
                            {me.statusText ?? options.find((o) => o.status === me.status)?.label}
                        </span>
                        <span className="text-dim">▴</span>
                    </button>
                </MenuTrigger>
                <MenuContent align="end">
                    {options.map((o) => (
                        <MenuItem
                            key={o.status}
                            icon={
                                <span className={presenceTone[shown(o.status)]}>
                                    {presenceGlyph[shown(o.status)]}
                                </span>
                            }
                            onSelect={() => void set({ status: o.status })}
                        >
                            <span className={cn(me.status === o.status && 'font-bold')}>
                                {o.label}
                            </span>
                            {o.hint && <span className="ml-auto pl-[2ch] text-dim">{o.hint}</span>}
                        </MenuItem>
                    ))}
                    <MenuSeparator />
                    <MenuItem icon="✎" onSelect={() => setEditing(true)}>
                        {me.statusText ? 'edit status text' : 'set status text'}
                    </MenuItem>
                    {me.statusText && (
                        <MenuItem
                            icon="×"
                            onSelect={() => void set({ status: me.status, text: null })}
                        >
                            clear status text
                        </MenuItem>
                    )}
                    <MenuSeparator />
                    <MenuItem icon="⚙" onSelect={() => void navigate({ to: '/settings' })}>
                        settings
                    </MenuItem>
                </MenuContent>
            </Menu>
            <Dialog
                open={editing}
                onOpenChange={setEditing}
                title="status text"
                description="shown next to your name to people you share a server with."
            >
                <form onSubmit={submit} className="flex flex-col gap-4">
                    <Field label="status">
                        <Input
                            autoFocus
                            value={text}
                            maxLength={STATUS_TEXT_MAX}
                            placeholder="out for lunch"
                            onChange={(e) => setText(e.target.value)}
                        />
                    </Field>
                    <DialogFooter>
                        <Button type="submit" variant="primary">
                            save
                        </Button>
                    </DialogFooter>
                </form>
            </Dialog>
        </>
    );
}
