import { useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useSettingsLayer } from '#app/lib/settings';
import { useQuery } from '@tanstack/react-query';
import { dmTitle, type ServerDetail, type ServerSummary } from '@petal/protocol';
import { strings } from '@petal/strings';
import { cn, Dialog, Screen } from '@petal/ui';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { closeOverlay, openOverlay, overlay } from '#app/lib/overlays';
import { dmsQuery } from '#app/lib/dms';
import { serversQuery } from '#app/lib/queries';
import { rich } from '#app/lib/rich';
import { useServices } from '#app/lib/services';
import { useMe } from './useMe';

const s = strings.shell.palette;
const settingsTabs = ['profile', 'appearance', 'voice', 'notifications', 'keys'] as const;

interface Entry {
    key: string;
    glyph?: string;
    label: string;
    where: string;
    userLabel?: boolean;
    userWhere?: boolean;
    run(): void;
}

export function CommandPalette() {
    const { api, queryClient } = useServices();
    const navigate = useNavigate();
    const { open: openSettings } = useSettingsLayer();
    const open = overlay.use() === 'palette';
    const servers = useQuery(serversQuery(api)).data;
    const dms = useQuery(dmsQuery(api)).data;
    const meId = useMe().id;
    const [query, setQuery] = useState('');
    const [sel, setSel] = useState(0);
    const phone = useMediaQuery(PHONE);

    useEffect(() => {
        if (open) {
            setQuery('');
            setSel(0);
        }
    }, [open]);

    const entries = useMemo<Entry[]>(() => {
        if (!open) return [];
        const go = (fn: () => void) => () => {
            closeOverlay();
            fn();
        };
        const list: Entry[] = [
            {
                key: 'home',
                glyph: '~ ',
                label: s.home,
                where: s.where.petal,
                run: go(() => void navigate({ to: '/' })),
            },
            ...settingsTabs.map((tab) => ({
                key: `settings:${tab}`,
                glyph: '⚙ ',
                label: strings.settings.tabs[tab],
                where: s.where.settings,
                run: go(() => openSettings(tab)),
            })),
            ...(import.meta.env.DEV
                ? [
                      {
                          key: 'debug',
                          glyph: '⚑ ',
                          label: s.debug,
                          where: s.where.dev,
                          run: go(() => void navigate({ to: '/debug' })),
                      },
                  ]
                : []),
            {
                key: 'create',
                glyph: '+ ',
                label: s.createServer,
                where: s.where.action,
                run: () => openOverlay('create-server'),
            },
            {
                key: 'join',
                glyph: '+ ',
                label: s.joinServer,
                where: s.where.action,
                run: () => openOverlay('join-server'),
            },
            {
                key: 'new-dm',
                glyph: '+ ',
                label: s.newMessage,
                where: s.where.action,
                run: () => openOverlay('new-dm'),
            },
        ];
        for (const dm of dms ?? []) {
            list.push({
                key: `d:${dm.id}`,
                glyph: dm.kind === 'dm' ? '@' : '&',
                label: dmTitle(dm, meId),
                where: s.where.direct,
                userLabel: true,
                run: go(
                    () => void navigate({ to: '/dm/$channelId', params: { channelId: dm.id } }),
                ),
            });
        }
        for (const server of (servers ?? []) as ServerSummary[]) {
            list.push({
                key: `s:${server.id}`,
                label: server.name,
                where: s.where.server,
                userLabel: true,
                run: go(
                    () =>
                        void navigate({
                            to: '/servers/$serverId',
                            params: { serverId: server.id },
                        }),
                ),
            });
            const detail = queryClient.getQueryData<ServerDetail>(['server', server.id]);
            for (const c of detail?.channels ?? []) {
                list.push({
                    key: `c:${c.id}`,
                    glyph: c.type === 'text' ? '#' : '♪ ',
                    label: c.name,
                    where: server.name,
                    userLabel: true,
                    userWhere: true,
                    run: go(
                        () =>
                            void navigate({
                                to: '/servers/$serverId/$channelId',
                                params: { serverId: server.id, channelId: c.id },
                            }),
                    ),
                });
            }
        }
        return list;
    }, [open, servers, dms, meId, queryClient, navigate, openSettings]);

    const q = query.trim().toLowerCase();
    const matches = q
        ? entries.filter((e) => `${e.label} ${e.where}`.toLowerCase().includes(q))
        : entries;
    const current = Math.min(sel, Math.max(0, matches.length - 1));

    const onKey = (e: KeyboardEvent) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (matches.length)
                setSel(
                    (current + (e.key === 'ArrowDown' ? 1 : matches.length - 1)) % matches.length,
                );
        } else if (e.key === 'Enter') {
            e.preventDefault();
            matches[current]?.run();
        }
    };

    if (phone)
        return (
            <Screen
                open={open}
                onOpenChange={(o) => !o && closeOverlay()}
                title={s.title}
                className="flex-col"
            >
                <div className="flex min-h-[56px] shrink-0 items-center gap-[1.5ch] border-b border-line px-[2ch]">
                    <span className="flex h-[40px] flex-1 items-center gap-[1ch] rounded-box border border-accent px-[1ch]">
                        <span aria-hidden className="text-dim">
                            ⌕
                        </span>
                        <input
                            autoFocus
                            enterKeyHint="go"
                            aria-label={s.input}
                            value={query}
                            onChange={(e) => {
                                setQuery(e.target.value);
                                setSel(0);
                            }}
                            onKeyDown={onKey}
                            placeholder={s.placeholder}
                            className="min-w-0 flex-1 bg-transparent caret-accent outline-none placeholder:text-dim"
                        />
                    </span>
                    <button
                        type="button"
                        onClick={closeOverlay}
                        className="-mr-[1ch] min-h-[44px] px-[1ch] text-dim outline-none hover:text-fg focus-visible:text-accent"
                    >
                        {strings.common.cancel}
                    </button>
                </div>
                <ul
                    role="listbox"
                    aria-label={s.results}
                    className="min-h-0 flex-1 animate-view-in overflow-y-auto"
                >
                    {matches.map((e, i) => (
                        <li
                            key={e.key}
                            role="option"
                            aria-selected={i === current}
                            onClick={() => e.run()}
                            className={cn(
                                'flex min-h-[52px] cursor-default items-center gap-[1.5ch] px-[2ch] hover:bg-bg-2 active:bg-select',
                                q && i === current && 'bg-select',
                            )}
                        >
                            <span
                                aria-hidden
                                className="grid size-[32px] shrink-0 place-items-center rounded-box bg-bg-3 text-accent"
                            >
                                {e.glyph?.trim() || (
                                    <span className="petal-content text-fg">
                                        {e.label.slice(0, 1)}
                                    </span>
                                )}
                            </span>
                            <span
                                className={cn(
                                    'min-w-0 flex-1 truncate',
                                    e.userLabel && 'petal-content',
                                )}
                            >
                                {e.label}
                            </span>
                            <span
                                className={cn(
                                    'shrink-0 text-[0.9em] text-dim',
                                    e.userWhere && 'petal-content',
                                )}
                            >
                                {e.where}
                            </span>
                        </li>
                    ))}
                    {!matches.length && <li className="px-[2ch] py-4 text-dim">{s.empty}</li>}
                </ul>
            </Screen>
        );

    return (
        <Dialog
            open={open}
            onOpenChange={(o) => !o && closeOverlay()}
            title={s.title}
            className="top-[30%]"
        >
            <div className="flex gap-[1ch] rounded-box border border-line px-[1ch] py-1 focus-within:border-accent">
                <span className="font-bold text-accent">›</span>
                <input
                    autoFocus
                    aria-label={s.input}
                    value={query}
                    onChange={(e) => {
                        setQuery(e.target.value);
                        setSel(0);
                    }}
                    onKeyDown={onKey}
                    placeholder={s.placeholder}
                    className="flex-1 bg-transparent caret-accent outline-none placeholder:text-dim"
                />
            </div>
            <ul role="listbox" aria-label={s.results} className="max-h-[40vh] overflow-y-auto">
                {matches.map((e, i) => (
                    <li
                        key={e.key}
                        role="option"
                        aria-selected={i === current}
                        onMouseEnter={() => setSel(i)}
                        onClick={() => e.run()}
                        className={cn(
                            'flex cursor-default gap-[1ch] px-[1ch]',
                            i === current && 'bg-select',
                        )}
                    >
                        <span className="w-[1ch] text-accent">{i === current ? '›' : ''}</span>
                        <span className="truncate">
                            {e.glyph && <span aria-hidden>{e.glyph}</span>}
                            <span className={cn(e.userLabel && 'petal-content')}>{e.label}</span>
                        </span>
                        <span
                            className={cn(
                                'ml-auto shrink-0 text-dim',
                                e.userWhere && 'petal-content',
                            )}
                        >
                            {e.where}
                        </span>
                    </li>
                ))}
                {!matches.length && <li className="px-[1ch] text-dim">{s.empty}</li>}
            </ul>
            <p className="text-dim">
                {rich(s.help, {
                    move: '↑↓',
                    open: strings.common.keys.enter,
                    close: strings.common.keys.esc,
                })}
            </p>
        </Dialog>
    );
}
