import { strings } from '@petal/strings';
import { Button, cn, Dialog, Kbd } from '@petal/ui';
import { closeOverlay, openOverlay, overlay } from '#app/lib/overlays';
import { prefs } from '#app/lib/prefs';
import { Content, rich } from '#app/lib/rich';
import { helpRows, keyLabel, keymap, nthLabel } from '#app/lib/keymap';

const s = strings.shell.keys;
const k = strings.common.keys;

type Row = [key: string, label: string, cased: boolean];

const extra: Row[] = [
    [k.esc, s.close, false],
    [`${k.bold} · ${k.italic} · ${k.code}`, strings.chat.formatting.keysEntry, false],
];

export function KeysHelp() {
    const open = overlay.use() === 'keys';
    const vim = prefs.use().vimKeys;
    const rows: Row[] = [
        ...helpRows
            .filter((r) => vim || r.ids.every((id) => keymap[id].group !== 'vim'))
            // Vim keys are case-sensitive (g vs G), so they skip the lowercase style.
            .map((r): Row => [
                r.nth === undefined ? keyLabel(...r.ids) : nthLabel(r.nth, r.ids),
                r.label,
                r.ids.some((id) => keymap[id].group === 'vim'),
            ]),
        ...extra,
    ];
    return (
        <Dialog open={open} onOpenChange={(o) => !o && closeOverlay()} title={s.title}>
            <div className="grid grid-cols-[16ch_1fr] gap-x-[2ch] gap-y-0.5">
                {rows.map(([key, d, cased]) => (
                    <div key={`${key} ${d}`} className="contents">
                        <span className={cn('text-accent', cased && 'petal-content')}>
                            <Kbd>{key}</Kbd>
                        </span>
                        <span className="text-dim">{d}</span>
                    </div>
                ))}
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
