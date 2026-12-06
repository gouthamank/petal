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
    Icon,
    Input,
    Menu,
    MenuContent,
    MenuItem,
    MenuSeparator,
    MenuTrigger,
    Sheet,
} from '@petal/ui';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { presenceTone } from '#app/lib/presence';
import { keys } from '#app/lib/queries';
import { useRealtime } from '#app/lib/realtime';
import { useServices } from '#app/lib/services';
import { flash } from '#app/lib/status';
import { useMe } from '#app/features/shell/useMe';
import { emitAck } from '#app/lib/socket';
import { Content } from '#app/lib/rich';
import { errorMessage } from '#app/lib/errors';

const s = strings.dms.statusMenu;

export const statusOptions: Array<{ status: SelectableStatus; label: string; hint: string }> = [
    { status: 'online', label: strings.dms.status.online, hint: '' },
    { status: 'idle', label: strings.dms.status.idle, hint: '' },
    { status: 'dnd', label: strings.dms.status.dnd, hint: s.hints.dnd },
    { status: 'invisible', label: strings.dms.status.invisible, hint: s.hints.invisible },
];

export const shown = (status: SelectableStatus) => (status === 'invisible' ? 'offline' : status);

// Setting your status and its text, shared by the desktop menu and the phone's you screen.
export function useStatusControls() {
    const { socket } = useRealtime();
    const qc = useQueryClient();
    const me = useMe();
    const phone = useMediaQuery(PHONE);
    const [editing, setEditing] = useState(false);
    const [text, setText] = useState('');

    useEffect(() => {
        if (editing) setText(me.statusText ?? '');
    }, [editing, me.statusText]);

    const set = async (next: { status: SelectableStatus; text?: string | null }) => {
        if (!socket) return flash(s.notConnected, 'error');
        const res = await emitAck(socket, 'presence:set', next);
        if (!res.ok) return flash(errorMessage(res.error), 'error');
        qc.setQueryData<Me | null>(keys.me, (m) =>
            m ? { ...m, status: res.data.status, statusText: res.data.text } : m,
        );
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        void set({ status: me.status, text: text.trim() || null });
        setEditing(false);
    };

    const field = (
        <Field label={s.field}>
            <Input
                autoFocus
                value={text}
                maxLength={STATUS_TEXT_MAX}
                placeholder={s.placeholder}
                onChange={(e) => setText(e.target.value)}
            />
        </Field>
    );
    const editor = phone ? (
        <Sheet open={editing} onOpenChange={setEditing} title={s.dialogTitle}>
            <form onSubmit={submit} className="flex flex-col gap-3 px-[2ch] pb-2">
                {field}
                <p className="text-[0.9em] text-dim">{s.dialogDescription}</p>
                <button
                    type="submit"
                    className="min-h-[48px] rounded-box bg-accent font-bold text-accent-ink outline-none hover:brightness-110 focus-visible:ring-2 focus-visible:ring-fg"
                >
                    {strings.common.save}
                </button>
            </form>
        </Sheet>
    ) : (
        <Dialog
            open={editing}
            onOpenChange={setEditing}
            title={s.dialogTitle}
            description={s.dialogDescription}
        >
            <form onSubmit={submit} className="flex flex-col gap-4">
                {field}
                <DialogFooter>
                    <Button type="submit" variant="primary">
                        {strings.common.save}
                    </Button>
                </DialogFooter>
            </form>
        </Dialog>
    );

    return { me, set, edit: () => setEditing(true), editor };
}

export function StatusMenu({ compact = false }: { compact?: boolean }) {
    const { api } = useServices();
    const { open: openSettings } = useSettingsLayer();
    const { me, set, edit, editor } = useStatusControls();

    const tone = presenceTone[shown(me.status)];
    if (compact) {
        return (
            <button
                type="button"
                onClick={() => openSettings()}
                className="relative -mr-[1ch] grid h-[44px] w-[44px] shrink-0 place-items-center rounded-[4px] outline-none hover:bg-bg-2 focus-visible:bg-select"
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
        );
    }
    return (
        <>
            <Menu>
                <MenuTrigger asChild>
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
                                {statusOptions.find((o) => o.status === me.status)?.label}
                            </span>
                        )}
                        <span className="text-dim" aria-hidden>
                            ▴
                        </span>
                        <span className="sr-only">, {s.trigger}</span>
                    </button>
                </MenuTrigger>
                <MenuContent align="end">
                    {statusOptions.map((o) => (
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
                    <MenuItem icon="✎" onSelect={edit}>
                        {me.statusText ? s.editText : s.setText}
                    </MenuItem>
                    {me.statusText && (
                        <MenuItem
                            icon={<Icon name="cross" />}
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
            {editor}
        </>
    );
}
