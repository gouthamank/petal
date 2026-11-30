import { strings } from '@petal/strings';
import { Dialog, Kbd } from '@petal/ui';
import { closeOverlay, overlay } from '#app/lib/overlays';
import { Content } from '#app/lib/rich';
import { Markdown } from './Markdown';

const s = strings.chat.formatting;
const k = strings.common.keys;

const rows = [
    [s.rows.bold, k.bold, null],
    [s.rows.italic, k.italic, null],
    [s.rows.strike, k.strike, null],
    [s.rows.code, k.code, null],
    [s.rows.block, k.code, s.blockShortcut],
    [s.rows.quote, k.quote, null],
    [s.rows.list, null, null],
    [s.rows.link, k.link, null],
] as const;

export function FormattingHelp() {
    const open = overlay.use() === 'formatting';
    return (
        <Dialog
            open={open}
            onOpenChange={(o) => !o && closeOverlay()}
            title={s.title}
            description={s.intro}
        >
            <table className="w-full border-separate border-spacing-x-[2ch] border-spacing-y-1">
                <thead>
                    <tr className="text-left text-dim">
                        <th className="font-normal">{s.type}</th>
                        <th className="font-normal">{s.result}</th>
                        <th className="font-normal">{s.shortcut}</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map(([row, shortcut, note]) => (
                        <tr key={row.label} className="align-top">
                            <td className="whitespace-pre text-accent">
                                <Content>{row.sample}</Content>
                            </td>
                            <td aria-label={row.label}>
                                <Markdown>{row.sample}</Markdown>
                            </td>
                            <td>
                                {shortcut && <Kbd>{shortcut}</Kbd>}
                                {note && <div className="text-dim">{note}</div>}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </Dialog>
    );
}
