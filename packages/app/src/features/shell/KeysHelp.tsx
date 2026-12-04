import { strings } from '@petal/strings';
import { Button, cn, Dialog, Kbd } from '@petal/ui';
import { closeOverlay, openOverlay, overlay } from '#app/lib/overlays';
import { prefs } from '#app/lib/prefs';
import { Content, rich } from '#app/lib/rich';
import { helpRows, keyLabel, keymap, nthLabel, type Group } from '#app/lib/keymap';

const s = strings.shell.keys;
const k = strings.common.keys;

type Section = keyof typeof s.sections;
type Row = { key: string; label: string; section: Section; cased: boolean };

const sectionOf: Record<Group, Section> = {
    general: 'move',
    message: 'message',
    call: 'call',
    stage: 'call',
    vim: 'vim',
};

const extra: Row[] = [
    { key: k.esc, label: s.close, section: 'move', cased: false },
    {
        key: `${k.bold} · ${k.italic} · ${k.code}`,
        label: strings.chat.formatting.keysEntry,
        section: 'composer',
        cased: false,
    },
];

const order: Section[] = ['move', 'composer', 'message', 'call', 'vim'];

export function KeysHelp() {
    const open = overlay.use() === 'keys';
    const vim = prefs.use().vimKeys;
    const rows: Row[] = [
        ...helpRows
            .filter((r) => vim || r.ids.every((id) => keymap[id].group !== 'vim'))
            .map((r): Row => {
                const group = keymap[r.ids[0]!].group;
                return {
                    key: r.nth === undefined ? keyLabel(...r.ids) : nthLabel(r.nth, r.ids),
                    label: r.label,
                    section: sectionOf[group],
                    // Vim keys are case-sensitive (g vs G), so they skip the lowercase style.
                    cased: group === 'vim',
                };
            }),
        ...extra,
    ];
    return (
        <Dialog open={open} onOpenChange={(o) => !o && closeOverlay()} title={s.title}>
            <div className="grid grid-cols-[max-content_1fr] gap-x-[2ch] gap-y-0.5">
                {order.map((section) => {
                    const list = rows.filter((r) => r.section === section);
                    if (!list.length) return null;
                    return (
                        <section key={section} className="contents">
                            <h3 className="petal-section-head col-span-2 mt-2 text-dim first:mt-0">
                                <span className="tui-only">── </span>
                                {s.sections[section]}
                            </h3>
                            {list.map((r) => (
                                <div key={`${r.key} ${r.label}`} className="contents">
                                    <span
                                        className={cn(
                                            'whitespace-nowrap text-accent',
                                            r.cased && 'petal-content',
                                        )}
                                    >
                                        <Kbd>{r.key}</Kbd>
                                    </span>
                                    <span className="text-dim">{r.label}</span>
                                </div>
                            ))}
                        </section>
                    );
                })}
            </div>
            <p className="text-dim">
                {vim
                    ? s.vimOn
                    : rich(s.vimOff, {
                          keys: (
                              <Content>
                                  {keyLabel('vimNext', 'vimPrev')},{' '}
                                  {keyLabel('vimFirst', 'vimLast')}
                              </Content>
                          ),
                      })}
            </p>
            <Button variant="ghost" onClick={() => openOverlay('formatting')}>
                {strings.chat.formatting.keysMore}
            </Button>
        </Dialog>
    );
}
