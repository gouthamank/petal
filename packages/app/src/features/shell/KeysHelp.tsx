import { strings } from '@petal/strings';
import { Button, Dialog, Kbd } from '@petal/ui';
import { closeOverlay, openOverlay, overlay } from '#app/lib/overlays';
import { helpRows, keyLabel, keymap, nthLabel, type Group } from '#app/lib/keymap';

const s = strings.shell.keys;
const k = strings.common.keys;

type Section = keyof typeof s.sections;
type Row = { key: string; label: string; section: Section };

const sectionOf: Record<Group, Section> = {
    general: 'move',
    message: 'message',
    call: 'call',
    stage: 'call',
};

const extra: Row[] = [
    { key: k.esc, label: s.close, section: 'move' },
    {
        key: `${k.bold} · ${k.italic} · ${k.code}`,
        label: strings.chat.formatting.keysEntry,
        section: 'composer',
    },
];

const order: Section[] = ['move', 'composer', 'message', 'call'];

const rows: Row[] = [
    ...helpRows.map((r): Row => ({
        key: r.nth === undefined ? keyLabel(...r.ids) : nthLabel(r.nth, r.ids),
        label: r.label,
        section: sectionOf[keymap[r.ids[0]!].group],
    })),
    ...extra,
];

// Every shortcut, grouped; shown by the ? help and in the Keys settings tab.
export function KeysList() {
    return (
        <div className="grid grid-cols-[max-content_1fr] gap-x-[2ch] gap-y-0.5">
            {order.map((section) => (
                <section key={section} className="contents">
                    <h3 className="petal-section-head col-span-2 mt-2 text-dim first:mt-0">
                        <span className="tui-only">── </span>
                        {s.sections[section]}
                    </h3>
                    {rows
                        .filter((r) => r.section === section)
                        .map((r) => (
                            <div key={`${r.key} ${r.label}`} className="contents">
                                <span className="whitespace-nowrap text-accent">
                                    <Kbd>{r.key}</Kbd>
                                </span>
                                <span className="text-dim">{r.label}</span>
                            </div>
                        ))}
                </section>
            ))}
        </div>
    );
}

export function KeysHelp() {
    const open = overlay.use() === 'keys';
    return (
        <Dialog open={open} onOpenChange={(o) => !o && closeOverlay()} title={s.title}>
            <KeysList />
            <Button variant="ghost" onClick={() => openOverlay('formatting')}>
                {strings.chat.formatting.keysMore}
            </Button>
        </Dialog>
    );
}
