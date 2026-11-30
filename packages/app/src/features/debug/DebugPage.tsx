import { useLayoutEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { strings } from '@petal/strings';
import { presenceGlyph, presenceStatuses } from '@petal/protocol';
import {
    Avatar,
    Box,
    Button,
    Check,
    Choice,
    cn,
    Dialog,
    DialogFooter,
    Field,
    IconButton,
    Input,
    Kbd,
    Menu,
    MenuContent,
    MenuItem,
    MenuSeparator,
    MenuTrigger,
    nameColor,
    Notice,
    PetalMark,
    Select,
    Spinner,
    Tabs,
    Tooltip,
} from '@petal/ui';
import type { ChatMessage } from '#app/lib/messages';
import { presenceTone } from '#app/lib/presence';
import { fonts, prefs, updatePrefs, type MessageLayout, type Prefs } from '#app/lib/prefs';
import { skins, themes, type Scheme } from '#app/lib/themes';
import { MessageLine } from '#app/features/chat/MessageLine';
import { MessageRun } from '#app/features/chat/MessageRun';
import { ME, sample, sampleActions, sampleLineProps } from '#app/features/chat/samples';

const lineProps = { ...sampleLineProps, actions: { ...sampleActions, thread: () => {} } };
import { activeRowClass, rowClass, SectionHead } from '#app/features/nav/NavPane';

const tokens = [
    'bg',
    'bg-2',
    'bg-3',
    'fg',
    'dim',
    'line',
    'select',
    'accent',
    'accent-ink',
    'ok',
    'warn',
    'err',
    'blue',
    'cyan',
    'magenta',
] as const;

const contrastPairs: Array<[fg: string, bg: string]> = [
    ['fg', 'bg'],
    ['fg', 'bg-2'],
    ['fg', 'select'],
    ['dim', 'bg'],
    ['dim', 'bg-2'],
    ['accent', 'bg'],
    ['accent-ink', 'accent'],
    ['ok', 'bg'],
    ['warn', 'bg'],
    ['err', 'bg'],
    ['blue', 'bg'],
    ['cyan', 'bg'],
    ['magenta', 'bg'],
    ['line', 'bg'],
];

function rgb(value: string): [number, number, number] | null {
    const hex = value.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)?.[1];
    if (hex) {
        const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
        return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as [number, number, number];
    }
    const m = value.match(/rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/);
    return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

function luminance([r, g, b]: [number, number, number]) {
    const lin = (c: number) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrast(a: string, b: string) {
    const x = rgb(a);
    const y = rgb(b);
    if (!x || !y) return null;
    const [hi, lo] = [luminance(x), luminance(y)].sort((p, q) => q - p) as [number, number];
    return (hi + 0.05) / (lo + 0.05);
}

function useTokenValues() {
    const p = prefs.use();
    const [values, setValues] = useState<Record<string, string>>({});
    useLayoutEffect(() => {
        const style = getComputedStyle(document.documentElement);
        setValues(
            Object.fromEntries(
                [...tokens, 'font'].map((t) => [t, style.getPropertyValue(`--petal-${t}`).trim()]),
            ),
        );
    }, [p]);
    return values;
}

function Compact(props: ComponentProps<typeof Select>) {
    return (
        <span className="w-[16ch] shrink-0">
            <Select {...props} />
        </span>
    );
}

function Controls() {
    const p = prefs.use();
    const set = (patch: Partial<Prefs>) => updatePrefs(patch);
    const themeSelect = (scheme: Scheme) => (
        <Compact
            className="w-auto"
            aria-label={`${scheme} theme`}
            value={scheme === 'dark' ? p.darkTheme : p.lightTheme}
            onChange={(e) =>
                set(
                    scheme === 'dark'
                        ? { darkTheme: e.target.value }
                        : { lightTheme: e.target.value },
                )
            }
        >
            {themes
                .filter((t) => t.scheme === scheme)
                .map((t) => (
                    <option key={t.id} value={t.id}>
                        {strings.settings.theme.names[t.id]}
                    </option>
                ))}
        </Compact>
    );
    const root = document.documentElement.dataset;
    return (
        <div className="sticky top-0 z-10 flex flex-col gap-1 border-b border-line bg-bg px-[2ch] py-2">
            <div className="flex flex-wrap items-center gap-x-[3ch] gap-y-1">
                <Choice
                    label="Style"
                    value={p.skin}
                    onChange={(skin) => set({ skin })}
                    options={skins.map((s) => ({ value: s, label: s }))}
                />
                <span className="text-line">│</span>
                <Choice
                    label="Mode"
                    value={p.themeMode}
                    onChange={(themeMode) => set({ themeMode })}
                    options={[
                        { value: 'system', label: 'system' },
                        { value: 'dark', label: 'dark' },
                        { value: 'light', label: 'light' },
                    ]}
                />
            </div>
            <div className="flex flex-wrap items-center gap-x-[2ch] gap-y-1">
                <span className="text-dim">dark</span>
                {themeSelect('dark')}
                <span className="text-dim">light</span>
                {themeSelect('light')}
                <span className="text-dim">density</span>
                <Compact
                    className="w-auto"
                    aria-label="Density"
                    value={p.density}
                    onChange={(e) => set({ density: e.target.value as Prefs['density'] })}
                >
                    <option value="cozy">cozy</option>
                    <option value="compact">compact</option>
                    <option value="dense">dense</option>
                </Compact>
                <span className="text-dim">font</span>
                <Compact
                    className="w-auto"
                    aria-label="Font"
                    value={p.font}
                    onChange={(e) => set({ font: e.target.value as Prefs['font'] })}
                >
                    {fonts.map((f) => (
                        <option key={f} value={f}>
                            {strings.settings.text.fonts[f]}
                        </option>
                    ))}
                </Compact>
                <span className="ml-auto text-dim">
                    skin={root.skin} theme={root.theme} scheme={root.scheme}
                    {root.glow !== undefined && ' glow'}
                </span>
            </div>
        </div>
    );
}

function Tokens() {
    const values = useTokenValues();
    return (
        <Box title="tokens" className="flex flex-col gap-3">
            <div className="grid grid-cols-[repeat(auto-fill,minmax(22ch,1fr))] gap-[1ch]">
                {tokens.map((t) => (
                    <div key={t} className="flex items-center gap-[1ch]">
                        <span
                            className="size-5 shrink-0 rounded-[3px] border border-line"
                            style={{ background: `var(--petal-${t})` }}
                        />
                        <span className="truncate">
                            {t} <span className="text-dim">{values[t]}</span>
                        </span>
                    </div>
                ))}
            </div>
            <p className="truncate text-dim">font: {values.font}</p>
            <table className="w-fit border-separate border-spacing-x-[2ch]">
                <thead>
                    <tr className="text-left text-dim">
                        <th className="font-normal">pair</th>
                        <th className="font-normal">sample</th>
                        <th className="font-normal">ratio</th>
                    </tr>
                </thead>
                <tbody>
                    {contrastPairs.map(([fg, bg]) => {
                        const ratio = contrast(values[fg] ?? '', values[bg] ?? '');
                        const tone =
                            ratio === null
                                ? 'text-dim'
                                : ratio >= 4.5
                                  ? 'text-ok'
                                  : ratio >= 3
                                    ? 'text-warn'
                                    : 'text-err';
                        return (
                            <tr key={`${fg}/${bg}`}>
                                <td>
                                    {fg} on {bg}
                                </td>
                                <td>
                                    <span
                                        className="px-[1ch]"
                                        style={{
                                            color: `var(--petal-${fg})`,
                                            background: `var(--petal-${bg})`,
                                        }}
                                    >
                                        the quick fox
                                    </span>
                                </td>
                                <td className={tone}>
                                    {ratio === null ? '?' : ratio.toFixed(2)}
                                    {ratio !== null && ratio < 3 && ' fail'}
                                    {ratio !== null && ratio >= 3 && ratio < 4.5 && ' large only'}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </Box>
    );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="grid grid-cols-[14ch_minmax(0,1fr)] items-start gap-x-[2ch] py-1">
            <span className="text-dim">{label}</span>
            <div className="flex flex-wrap items-center gap-x-[2ch] gap-y-1">{children}</div>
        </div>
    );
}

function Widgets({ disabled }: { disabled: boolean }) {
    const [choice, setChoice] = useState<'a' | 'b' | 'c'>('a');
    const [tab, setTab] = useState<'one' | 'two' | 'three'>('one');
    const [checked, setChecked] = useState(true);
    const [open, setOpen] = useState(false);
    return (
        <Box title="controls">
            <Row label="button">
                {(['default', 'primary', 'danger', 'ghost'] as const).map((v) => (
                    <Button key={v} variant={v} disabled={disabled}>
                        {v}
                    </Button>
                ))}
            </Row>
            <Row label="icon button">
                <IconButton label="reply" disabled={disabled}>
                    ↩
                </IconButton>
                <IconButton label="more" disabled={disabled}>
                    ⋯
                </IconButton>
                <Tooltip content="tooltip text">
                    <IconButton label="hover me">?</IconButton>
                </Tooltip>
            </Row>
            <Row label="input">
                <Input placeholder="placeholder" disabled={disabled} className="w-[24ch]" />
                <Input defaultValue="with a value" disabled={disabled} className="w-[24ch]" />
            </Row>
            <Row label="field">
                <div className="flex w-[40ch] flex-col gap-2">
                    <Field label="with hint" hint="a hint under the control">
                        <Input disabled={disabled} />
                    </Field>
                    <Field label="with error" error="something went wrong">
                        <Input defaultValue="bad value" disabled={disabled} />
                    </Field>
                </div>
            </Row>
            <Row label="select">
                <Compact disabled={disabled} defaultValue="two">
                    <option value="one">one</option>
                    <option value="two">two</option>
                </Compact>
            </Row>
            <Row label="choice">
                <Choice
                    label="Sample choice"
                    value={choice}
                    onChange={setChoice}
                    options={[
                        { value: 'a', label: 'first' },
                        { value: 'b', label: 'second' },
                        { value: 'c', label: 'third' },
                    ]}
                />
            </Row>
            <Row label="check">
                <Check checked={checked} onChange={setChecked}>
                    a checkbox <span className="text-dim">· with a note</span>
                </Check>
                <Check checked={!checked} onChange={(c) => setChecked(!c)}>
                    the opposite
                </Check>
            </Row>
            <Row label="tabs">
                <Tabs
                    value={tab}
                    onChange={setTab}
                    tabs={[
                        { value: 'one', label: 'one' },
                        { value: 'two', label: 'two' },
                        { value: 'three', label: 'three' },
                    ]}
                />
            </Row>
            <Row label="menu">
                <Menu>
                    <MenuTrigger asChild>
                        <Button>open menu</Button>
                    </MenuTrigger>
                    <MenuContent align="start">
                        <MenuItem onSelect={() => {}} icon="~">
                            item with icon
                        </MenuItem>
                        <MenuItem
                            onSelect={() => {}}
                            icon={<Avatar name="Weekend Club" size={16} />}
                        >
                            item with avatar
                        </MenuItem>
                        <MenuSeparator />
                        <MenuItem onSelect={() => {}} icon="+">
                            another item
                        </MenuItem>
                        <MenuItem onSelect={() => {}} icon="✗" tone="danger">
                            danger item
                        </MenuItem>
                    </MenuContent>
                </Menu>
            </Row>
            <Row label="dialog">
                <Button onClick={() => setOpen(true)}>open dialog</Button>
                <Dialog
                    open={open}
                    onOpenChange={setOpen}
                    title="dialog title"
                    description="a description line under the title."
                >
                    <Field label="name">
                        <Input defaultValue="Weekend Club" />
                    </Field>
                    <DialogFooter>
                        <Button variant="ghost" onClick={() => setOpen(false)}>
                            cancel
                        </Button>
                        <Button variant="primary" onClick={() => setOpen(false)}>
                            save
                        </Button>
                    </DialogFooter>
                </Dialog>
            </Row>
        </Box>
    );
}

function Display() {
    return (
        <Box title="display" aside="aside text">
            <Row label="text">
                <span>normal</span>
                <b>bold</b>
                <span className="text-dim">dim</span>
                <span className="text-accent">accent</span>
                <span className="text-ok">ok</span>
                <span className="text-warn">warn</span>
                <span className="text-err">err</span>
                <span className="text-blue">blue</span>
                <span className="text-cyan">cyan</span>
                <span className="text-magenta">magenta</span>
            </Row>
            <Row label="surfaces">
                {(['bg', 'bg-2', 'bg-3', 'select'] as const).map((s) => (
                    <span key={s} className="px-[1ch]" style={{ background: `var(--petal-${s})` }}>
                        {s}
                    </span>
                ))}
                <span className="bg-accent px-[1ch] text-accent-ink">accent</span>
            </Row>
            <Row label="kbd">
                <Kbd>ctrl</Kbd>
                <Kbd>K</Kbd>
            </Row>
            <Row label="notice">
                <div className="flex flex-col gap-1">
                    <Notice>an info notice</Notice>
                    <Notice tone="success">a success notice</Notice>
                    <Notice tone="error">an error notice</Notice>
                </div>
            </Row>
            <Row label="spinner">
                <Spinner />
                <PetalMark />
            </Row>
            <Row label="avatar">
                {[14, 16, 18, 20, 28, 36].map((size) => (
                    <Avatar key={size} name="Junebug" size={size} />
                ))}
                <Avatar name="Weekend Club" size={28} />
                <Avatar name="you" size={28} />
            </Row>
            <Row label="names">
                {['june', 'ada', 'olive', 'kit', 'mo', 'sam'].map((n) => (
                    <b key={n} className={nameColor(n, false)}>
                        {n}
                    </b>
                ))}
                <b className={nameColor(ME, true)}>you</b>
            </Row>
            <Row label="presence">
                {presenceStatuses.map((s) => (
                    <span key={s}>
                        <span className={presenceTone[s]}>{presenceGlyph[s]}</span> {s}
                    </span>
                ))}
            </Row>
            <Row label="box">
                <div className="flex w-full flex-wrap gap-[2ch] pt-2">
                    <Box title="plain" className="min-w-[20ch]">
                        content
                    </Box>
                    <Box title="focused" focus className="min-w-[20ch]">
                        content
                    </Box>
                </div>
            </Row>
        </Box>
    );
}

function Nav() {
    return (
        <Box title="nav rows" className="petal-sidebar w-[34ch]">
            <div className="petal-sidebar-body py-2">
                <SectionHead aside="+">text channels</SectionHead>
                <div className={rowClass}>
                    <span className="text-dim">#</span> general
                </div>
                <div className={cn(rowClass, activeRowClass)}>
                    <span className="text-accent">#</span> active channel
                </div>
                <div className={cn(rowClass, 'text-fg')}>
                    <span className="text-dim">#</span> unread channel
                    <span className="ml-auto text-accent">•</span>
                </div>
                <div className={rowClass}>
                    <span className="text-dim">#</span> with mention
                    <span className="ml-auto rounded-[3px] bg-accent px-[0.5ch] text-accent-ink">
                        @2
                    </span>
                </div>
                <SectionHead>voice channels</SectionHead>
                <div className={rowClass}>
                    <span className="text-dim">♪</span> lounge
                </div>
                <div className={cn(rowClass, 'pl-[3ch]')}>
                    <Avatar name="Junebug" size={16} /> Junebug
                </div>
            </div>
        </Box>
    );
}

const longText =
    'a longer message that wraps onto a second line so the hanging indent and line height are visible in every layout, with `inline code` and a [link](https://example.com).';

const conversation: ChatMessage[][] = [
    [
        sample('d1', 'june', 'plain message', 0),
        sample('d2', 'june', longText, 1),
        sample('d3', 'june', `mentions <@${ME}> and has reactions`, 2, {
            mentions: [ME],
            reactions: [
                { emoji: '🌸', userIds: [ME] },
                { emoji: '👍', userIds: ['june', 'ada'] },
            ],
        }),
    ],
    [
        sample('d4', ME, '**bold**, _italic_, ~~struck~~\n> a quote\n```\ncode block\n```', 3, {
            editedAt: new Date(Date.UTC(2026, 0, 1, 9, 4)).toISOString(),
        }),
        sample('d5', ME, 'a reply', 5, {
            replyTo: {
                id: 'd1',
                authorId: 'june',
                authorName: 'Junebug',
                content: 'plain message',
            },
        }),
        sample('d6', ME, 'with an attachment', 6, {
            attachments: [
                { id: 'a1', name: 'notes.pdf', size: 48213, mime: 'application/pdf', url: '#' },
            ],
        }),
    ],
    [
        sample('d7', 'june', 'starts a thread', 8, {
            thread: {
                replyCount: 3,
                lastReplyAt: new Date(Date.UTC(2026, 0, 1, 9, 12)).toISOString(),
                participantIds: ['june', ME],
            },
        }),
        sample('d8', 'june', 'deleted', 9, { deletedAt: new Date().toISOString() }),
    ],
    [
        sample('d9', ME, 'sending…', 10, { pending: true }),
        sample('d10', ME, 'failed to send', 11, { failed: 'network error' }),
    ],
];

function Messages() {
    const layout = prefs.use().messageLayout;
    return (
        <Box
            title="messages"
            aside={
                <Choice<MessageLayout>
                    label="Layout"
                    value={layout}
                    onChange={(messageLayout) => updatePrefs({ messageLayout })}
                    options={[
                        { value: 'tree', label: 'tree' },
                        { value: 'grouped', label: 'avatars' },
                        { value: 'boxed', label: 'boxed' },
                        { value: 'inline', label: 'inline' },
                    ]}
                />
            }
            className="px-0 pb-4"
        >
            {layout === 'inline'
                ? conversation
                      .flat()
                      .map((m) => (
                          <MessageLine key={m.id} message={m} layout="inline" {...lineProps} />
                      ))
                : conversation.map((run) => (
                      <MessageRun key={run[0]!.id} messages={run} layout={layout} {...lineProps} />
                  ))}
        </Box>
    );
}

export function DebugPage() {
    const [disabled, setDisabled] = useState(false);
    return (
        <main className="flex min-w-0 flex-1 flex-col overflow-y-auto">
            <Controls />
            <div className="flex flex-col gap-6 px-[2ch] py-5">
                <div className="flex items-baseline gap-[2ch]">
                    <h1 className="font-bold">
                        <span className="text-accent">⚑</span> ui debug
                    </h1>
                    <Check checked={disabled} onChange={setDisabled}>
                        disable controls
                    </Check>
                </div>
                <Tokens />
                <Widgets disabled={disabled} />
                <div className="flex flex-wrap items-start gap-[2ch]">
                    <Nav />
                    <div className="min-w-[40ch] flex-1">
                        <Display />
                    </div>
                </div>
                <Messages />
            </div>
        </main>
    );
}
