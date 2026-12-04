import { useEffect, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSettingsLayer } from '#app/lib/settings';
import { presenceGlyph, STATUS_TEXT_MAX, type Me, type SelectableStatus } from '@petal/protocol';
import { strings } from '@petal/strings';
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
import { emitAck } from '#app/lib/socket';
import { Content } from '#app/lib/rich';

const s = strings.dms.statusMenu;

const options: Array<{ status: SelectableStatus; label: string; hint: string }> = [
    { status: 'online', label: strings.dms.status.online, hint: '' },
    { status: 'idle', label: strings.dms.status.idle, hint: '' },
    { status: 'dnd', label: strings.dms.status.dnd, hint: s.hints.dnd },
    { status: 'invisible', label: strings.dms.status.invisible, hint: s.hints.invisible },
];

const shown = (status: SelectableStatus) => (status === 'invisible' ? 'offline' : status);

export function StatusMenu({ compact = false }: { compact?: boolean }) {
    const { api } = useServices();
    const { socket } = useRealtime();
    const qc = useQueryClient();
    const { open: openSettings } = useSettingsLayer();
    const me = useMe();
    const [editing, setEditing] = useState(false);
    const [text, setText] = useState('');

    useEffect(() => {
        if (editing) setText(me.statusText ?? '');
    }, [editing, me.statusText]);

    const set = async (next: { status: SelectableStatus; text?: string | null }) => {
        if (!socket) return flash(s.notConnected, 'error');
        const res = await emitAck(socket, 'presence:set', next);
        if (!res.ok) return flash(res.error.message, 'error');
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
                    {compact ? (
                        <button
                            type="button"
                            className="relative -mr-[1ch] grid h-[44px] w-[44px] shrink-0 place-items-center rounded-[4px] outline-none focus-visible:bg-select data-[state=open]:bg-select"
                        >
                            <span aria-hidden className="contents">
                                <Avatar name={me.name} src={api.assetUrl(me.image)} size={28} />
                            </span>
                            <span
                                aria-hidden
                                className={cn(
                                    'absolute right-1 bottom-1 rounded-full bg-bg px-px text-[0.7em] leading-none',
                                    tone,
                                )}
                            >
                                {presenceGlyph[shown(me.status)]}
                            </span>
                            <span className="sr-only">
                                <Content>{me.name}</Content>, {s.trigger}
                            </span>
                        </button>
                    ) : (
                        <button
                            type="button"
                            className="flex max-w-[40ch] items-center gap-[1ch] border-l border-line px-[1ch] text-left outline-none hover:bg-bg-2 focus-visible:bg-select data-[state=open]:bg-select"
                        >
                            <span aria-hidden className={tone}>
                                {presenceGlyph[shown(me.status)]}
                            </span>
                            <span aria-hidden className="contents">
                                <Avatar
                                    name={me.name}
                                    src={api.assetUrl(me.image)}
                                    size={14}
                                    className="-translate-y-px"
                                />
                            </span>
                            <span className="petal-content text-accent">{me.name}</span>
                            {me.statusText ? (
                                <span className="petal-content min-w-0 truncate text-dim">
                                    {me.statusText}
                                </span>
                            ) : (
                                <span className="min-w-0 truncate text-dim">
                                    {options.find((o) => o.status === me.status)?.label}
                                </span>
                            )}
                            <span className="text-dim" aria-hidden>
                                ▴
                            </span>
                            <span className="sr-only">, {s.trigger}</span>
                        </button>
                    )}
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
                        {me.statusText ? s.editText : s.setText}
                    </MenuItem>
                    {me.statusText && (
                        <MenuItem
                            icon="×"
                            onSelect={() => void set({ status: me.status, text: null })}
                        >
                            {s.clearText}
                        </MenuItem>
                    )}
                    <MenuSeparator />
                    <MenuItem icon="⚙" onSelect={() => openSettings()}>
                        {s.settings}
                    </MenuItem>
                </MenuContent>
            </Menu>
            <Dialog
                open={editing}
                onOpenChange={setEditing}
                title={s.dialogTitle}
                description={s.dialogDescription}
            >
                <form onSubmit={submit} className="flex flex-col gap-4">
                    <Field label={s.field}>
                        <Input
                            autoFocus
                            value={text}
                            maxLength={STATUS_TEXT_MAX}
                            placeholder={s.placeholder}
                            onChange={(e) => setText(e.target.value)}
                        />
                    </Field>
                    <DialogFooter>
                        <Button type="submit" variant="primary">
                            {strings.common.save}
                        </Button>
                    </DialogFooter>
                </form>
            </Dialog>
        </>
    );
}
