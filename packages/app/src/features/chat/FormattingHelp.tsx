import { strings } from '@petal/strings';
import { Dialog, Kbd } from '@petal/ui';
import { PageHeader, PhoneScreen } from '#app/features/servers/dialogs/phone';
import { PHONE, useMediaQuery } from '#app/lib/media';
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
    const phone = useMediaQuery(PHONE);
    if (phone)
        return (
            <PhoneScreen open={open} onClose={closeOverlay} title={s.title}>
                <PageHeader
                    title={s.title}
                    onBack={closeOverlay}
                    backLabel={strings.common.close}
                />
                <div className="min-h-0 flex-1 animate-view-in overflow-y-auto pb-4">
                    <p className="px-[2ch] py-3 text-dim">{s.phoneIntro}</p>
                    {rows.map(([row]) => (
                        <div key={row.label} className="border-t border-line px-[2ch] py-2.5">
                            <div className="whitespace-pre text-accent">
                                <Content>{row.sample}</Content>
                            </div>
                            <div aria-label={row.label} className="mt-0.5">
                                <Markdown>{row.sample}</Markdown>
                            </div>
                        </div>
                    ))}
                </div>
            </PhoneScreen>
        );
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
