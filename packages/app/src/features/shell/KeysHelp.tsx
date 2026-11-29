import { Dialog, Kbd } from '@petal/ui';
import { closeOverlay, overlay } from '../../lib/overlays';
import { prefs } from '../../lib/prefs';

const base: Array<[string, string]> = [
    ['ctrl+k', 'jump to a server, channel or setting'],
    ['alt+↑ / alt+↓', 'previous / next channel'],
    ['ctrl+shift+m', 'mute / unmute in a call'],
    ['ctrl+shift+d', 'deafen / undeafen'],
    ['ctrl+shift+i', 'webrtc inspector'],
    ['?', 'this help'],
    ['esc', 'close dialogs and menus'],
];
const vim: Array<[string, string]> = [
    ['j / k', 'next / previous channel'],
    ['gg / G', 'first / last channel'],
];

export function KeysHelp() {
    const open = overlay.use() === 'keys';
    const rows = prefs.use().vimKeys ? [...base, ...vim] : base;
    return (
        <Dialog open={open} onOpenChange={(o) => !o && closeOverlay()} title="keys">
            <div className="grid grid-cols-[16ch_1fr] gap-x-[2ch] gap-y-0.5">
                {rows.map(([k, d]) => (
                    <div key={k} className="contents">
                        <span className="text-accent">
                            <Kbd>{k}</Kbd>
                        </span>
                        <span className="text-dim">{d}</span>
                    </div>
                ))}
            </div>
            <p className="text-dim">
                {prefs.get().vimKeys
                    ? 'vim keys are on.'
                    : 'vim keys (j/k, gg/G) can be turned on in settings.'}
            </p>
        </Dialog>
    );
}
