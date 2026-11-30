import type { ReactNode } from 'react';
import { strings } from '@petal/strings';
import { Button, Dialog, Kbd } from '@petal/ui';
import { closeOverlay, openOverlay, overlay } from '#app/lib/overlays';
import { prefs } from '#app/lib/prefs';
import { Content, rich } from '#app/lib/rich';
import { shortcutLabel } from '#app/features/voice/shortcuts';

const s = strings.shell.keys;
const k = strings.common.keys;

const base: Array<[ReactNode, string]> = [
    [k.jump, s.jump],
    [k.channels, s.channels],
    [shortcutLabel('mute'), s.mute],
    [shortcutLabel('deafen'), s.deafen],
    [shortcutLabel('camera'), s.camera],
    [shortcutLabel('screen'), s.screen],
    [shortcutLabel('inspect'), s.inspector],
    ['?', s.help],
    [k.esc, s.close],
    [`${k.bold} · ${k.italic} · ${k.code}`, strings.chat.formatting.keysEntry],
];
const vim: Array<[ReactNode, string]> = [
    [<Content key="jk">j / k</Content>, s.vimStep],
    [<Content key="gg">gg / G</Content>, s.vimEnds],
];

export function KeysHelp() {
    const open = overlay.use() === 'keys';
    const rows = prefs.use().vimKeys ? [...base, ...vim] : base;
    return (
        <Dialog open={open} onOpenChange={(o) => !o && closeOverlay()} title={s.title}>
            <div className="grid grid-cols-[16ch_1fr] gap-x-[2ch] gap-y-0.5">
                {rows.map(([key, d]) => (
                    <div key={d} className="contents">
                        <span className="text-accent">
                            <Kbd>{key}</Kbd>
                        </span>
                        <span className="text-dim">{d}</span>
                    </div>
                ))}
            </div>
            <p className="text-dim">
                {prefs.get().vimKeys
                    ? s.vimOn
                    : rich(s.vimOff, { keys: <Content>j/k, gg/G</Content> })}
            </p>
            <Button variant="ghost" onClick={() => openOverlay('formatting')}>
                {strings.chat.formatting.keysMore}
            </Button>
        </Dialog>
    );
}
