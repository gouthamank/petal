import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useParams, useRouterState } from '@tanstack/react-router';
import { strings } from '@petal/strings';
import { Button, cn, Icon, Kbd, Spinner, Tooltip, type IconName } from '@petal/ui';
import {
    leaveVoice,
    retryMic,
    toggleCamera,
    toggleDeafen,
    toggleMute,
    toggleScreen,
} from '#app/voice/controller';
import { MIC_BLOCKED, MIC_UNAVAILABLE } from '#app/voice/mic';
import { participants, voice } from '#app/voice/store';
import { useServices } from '#app/lib/services';
import { inspectorOpen, inspectorPopped, toggleInspector } from '#app/voice/ui';
import { prefs } from '#app/lib/prefs';
import { Content, rich } from '#app/lib/rich';
import { ariaKeys, keyLabel as bindingLabel } from '#app/lib/keymap';
import { handBack } from '#app/lib/regions';
import { useRovingList } from '#app/lib/roving';
import { Elapsed } from './Elapsed';
import { useCallInfo } from './useCallInfo';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { keyLabel } from './usePushToTalk';
import { playLeaveRipple, resetCallBarEntry, useCallBarEntry } from './callBarMotion';
import { watchSpeaking } from '#app/voice/levels';
import { useMe } from '#app/features/shell/useMe';

type CallAction = 'mute' | 'deafen' | 'camera' | 'screen' | 'inspect';

const s = strings.voice.bar;
const sm = strings.voice.moderation;

const leave = (button: HTMLElement) => {
    playLeaveRipple(button);
    // The bar is about to go, so focus moves out first instead of falling to the page.
    handBack(button.closest('[data-call-bar]'), null);
    void leaveVoice();
};

export function CallBar() {
    const v = voice.use();
    const enter = useCallBarEntry();
    const ended = v.status === 'idle' || v.status === 'error';
    const toolbar = useRovingList<HTMLDivElement>({ rows: 'button', toolbar: true });
    useEffect(() => {
        if (ended) resetCallBarEntry();
    }, [ended]);
    const docked = inspectorOpen.use();
    const popped = inspectorPopped.use();
    const inspecting = docked || popped;
    const call = useCallInfo();
    const { pushToTalk: ptt, pttKey } = prefs.use();
    const { platform } = useServices();
    const here = (participants.use()[v.channelId ?? ''] ?? []).length;
    const navigate = useNavigate();
    const phone = useMediaQuery(PHONE);
    // Phone browsers have no screen capture, so the button would only ever fail there.
    const canShare = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getDisplayMedia;
    const { channelId: viewing } = useParams({ strict: false });
    const path = useRouterState({ select: (r) => r.location.pathname });
    const openCall = () => {
        const { channelId, serverId } = voice.get();
        if (!channelId) return;
        if (serverId) {
            void navigate({ to: '/servers/$serverId/$channelId', params: { serverId, channelId } });
        } else {
            void navigate({ to: '/dm/$channelId/call', params: { channelId } });
        }
    };
    if (v.status === 'idle' || v.status === 'error') return null;
    const title = call.title ?? strings.voice.call.voice;
    const toggle = (
        on: boolean,
        label: string,
        icon: IconName,
        off: boolean | undefined,
        action: CallAction,
        onClick: () => void,
        danger = false,
        locked?: string,
    ) => {
        const button = (
            <Button
                variant={on ? (danger ? 'danger' : 'primary') : 'default'}
                onClick={onClick}
                disabled={!!locked}
                aria-label={label}
                aria-pressed={on}
                aria-keyshortcuts={ariaKeys(action)}
                data-region-default={action === 'mute' ? '' : undefined}
            >
                <Icon name={icon} off={off} boxed={!!locked} large />
            </Button>
        );
        return (
            <Tooltip
                content={
                    locked ?? (
                        <>
                            {label} · <Kbd>{bindingLabel(action)}</Kbd>
                        </>
                    )
                }
            >
                {locked ? (
                    // Disabled buttons swallow pointer events, so the tooltip hangs off a wrapper.
                    <span>{button}</span>
                ) : (
                    button
                )}
            </Tooltip>
        );
    };
    const silenced = v.serverDeafened ? sm.deafenedHint : v.serverMuted ? sm.mutedHint : undefined;

    // One component for both phone states, so its buttons can glide between them.
    if (phone) {
        return (
            <PhoneCallBar
                // A DM's conversation and its call share an id; only the call page counts.
                glyph={call.glyph}
                expanded={
                    viewing === v.channelId && (v.serverId !== null || path.endsWith('/call'))
                }
                title={title}
                titleIsContent={call.title !== null}
                place={call.place}
                nameOf={call.name}
                onOpen={openCall}
                silenced={silenced}
                canShare={canShare}
            />
        );
    }

    return (
        <div
            role="region"
            data-call-bar
            data-region="call"
            ref={enter}
            aria-label={s.region}
            className="relative flex shrink-0 flex-wrap items-center gap-x-[2ch] gap-y-1 border-t-2 border-accent bg-accent/10 px-[1ch] py-1.5"
        >
            <div
                ref={toolbar.ref}
                role="toolbar"
                aria-label={s.region}
                onFocus={toolbar.onFocus}
                onKeyDown={toolbar.onKeyDown}
                className="contents"
            >
                <button
                    type="button"
                    onClick={openCall}
                    aria-label={s.open(title)}
                    className="-mx-[0.5ch] flex min-w-0 items-center gap-[1ch] rounded-[3px] px-[0.5ch] text-left outline-none hover:bg-accent/15 focus-visible:bg-accent/15"
                >
                    {v.status !== 'connected' && <Spinner />}
                    <span className="truncate font-bold text-accent">
                        <span aria-hidden data-call-origin>
                            {call.glyph}
                        </span>{' '}
                        <span className={cn(call.title !== null && 'petal-content')}>{title}</span>
                    </span>
                    {call.place.text && (
                        <span
                            className={cn(
                                'truncate text-dim',
                                call.place.content && 'petal-content',
                            )}
                        >
                            {call.place.text}
                        </span>
                    )}
                    <span className="text-dim">·</span>
                    {v.status === 'connected' && v.since ? (
                        <span className="text-fg">
                            <Elapsed since={v.since} />
                        </span>
                    ) : (
                        <span className="text-warn">{s.status[v.status]}</span>
                    )}
                    {here > 0 && <span className="text-dim">· {s.inCall(here)}</span>}
                </button>
                {v.error && (
                    <span className="text-warn">
                        <span aria-hidden>⊗</span> {v.error}
                        {v.error === MIC_UNAVAILABLE && (
                            <Button variant="ghost" onClick={() => void retryMic()}>
                                {s.retryMic}
                            </Button>
                        )}
                        {v.error === MIC_BLOCKED && platform.openPrivacySettings && (
                            <Button
                                variant="ghost"
                                onClick={() => platform.openPrivacySettings?.('microphone')}
                            >
                                {s.openSettings}
                            </Button>
                        )}
                    </span>
                )}
                {(v.serverMuted || v.serverDeafened) && (
                    <span className="text-warn">
                        <Icon boxed off name={v.serverDeafened ? 'headphones' : 'mic'} />{' '}
                        {v.serverDeafened ? sm.serverDeafened : sm.serverMuted}
                    </span>
                )}
                <span className="ml-auto flex flex-wrap items-center gap-x-[2ch]">
                    {ptt && !silenced && !v.muted && !v.deafened && (
                        <span
                            aria-live="polite"
                            className={cn('px-[1ch]', v.pttIdle ? 'text-dim' : 'bg-ok/20 text-ok')}
                        >
                            {v.pttIdle ? (
                                rich(s.holdToTalk, { key: <Content>{keyLabel(pttKey)}</Content> })
                            ) : (
                                <>
                                    <span aria-hidden>●</span> {s.talking}
                                </>
                            )}
                        </span>
                    )}
                    {toggle(
                        v.muted,
                        v.muted ? s.unmute : s.mute,
                        'mic',
                        v.muted,
                        'mute',
                        () => void toggleMute(),
                        true,
                        silenced,
                    )}
                    {toggle(
                        v.deafened,
                        v.deafened ? s.undeafen : s.deafen,
                        'headphones',
                        v.deafened,
                        'deafen',
                        () => void toggleDeafen(),
                        true,
                        v.serverDeafened ? sm.deafenedHint : undefined,
                    )}
                    {toggle(
                        !!v.local.camera,
                        s.camera,
                        'camera',
                        !v.local.camera,
                        'camera',
                        () => void toggleCamera(),
                    )}
                    {canShare &&
                        toggle(
                            !!v.local.screen,
                            s.screen,
                            'screen',
                            undefined,
                            'screen',
                            () => void toggleScreen(),
                        )}
                    {toggle(
                        inspecting,
                        s.inspect,
                        'inspect',
                        undefined,
                        'inspect',
                        toggleInspector,
                    )}
                    <Tooltip content={s.leave}>
                        <Button
                            variant="danger"
                            aria-label={s.leave}
                            onClick={(e) => leave(e.currentTarget)}
                        >
                            <Icon name="leave" large />
                        </Button>
                    </Tooltip>
                </span>
            </div>
        </div>
    );
}

function useSpeaker(channelId: string | null): string | null {
    const me = useMe();
    const ids = (participants.use()[channelId ?? ''] ?? [])
        .map((p) => p.userId)
        .filter((id) => id !== me.id);
    const [talking, setTalking] = useState<string[]>([]);
    const key = ids.join(',');
    useEffect(() => {
        setTalking([]);
        const stops = key
            .split(',')
            .filter(Boolean)
            .map((id) =>
                watchSpeaking(id, (on) =>
                    setTalking((t) =>
                        on ? [...t.filter((x) => x !== id), id] : t.filter((x) => x !== id),
                    ),
                ),
            );
        return () => stops.forEach((stop) => stop());
    }, [key]);
    return talking.at(-1) ?? null;
}

const MORPH_MS = 320;
const MORPH_EASE = 'cubic-bezier(0.4, 0, 0.2, 1)';

// Plays the change between the compact and expanded bar: kept buttons glide from their old box to
// the new one, the bar eases to its new height, and anything that just appeared fades in.
function useMorph(expanded: boolean) {
    const bar = useRef<HTMLDivElement | null>(null);
    const mic = useRef<HTMLButtonElement>(null);
    const hangUp = useRef<HTMLButtonElement>(null);
    const last = useRef<{ expanded: boolean; mic?: DOMRect; hangUp?: DOMRect; height?: number }>(
        null,
    );
    useLayoutEffect(() => {
        const now = {
            expanded,
            mic: mic.current?.getBoundingClientRect(),
            hangUp: hangUp.current?.getBoundingClientRect(),
            height: bar.current?.getBoundingClientRect().height,
        };
        const prev = last.current;
        last.current = now;
        const el = bar.current;
        if (!prev || prev.expanded === expanded || !el || typeof el.animate !== 'function') return;
        if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
        const glide = (node: HTMLElement | null, from?: DOMRect, to?: DOMRect) => {
            if (!node || !from?.width || !to?.width) return;
            node.animate(
                [
                    {
                        transformOrigin: '0 0',
                        transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`,
                    },
                    { transformOrigin: '0 0', transform: 'none' },
                ],
                { duration: MORPH_MS, easing: MORPH_EASE },
            );
        };
        glide(mic.current, prev.mic, now.mic);
        glide(hangUp.current, prev.hangUp, now.hangUp);
        if (prev.height && now.height) {
            el.animate([{ height: `${prev.height}px` }, { height: `${now.height}px` }], {
                duration: MORPH_MS,
                easing: MORPH_EASE,
            });
        }
        el.querySelectorAll<HTMLElement>('[data-morph-in]').forEach((node, i) =>
            node.animate(
                [
                    { opacity: 0, transform: 'scale(0.6)' },
                    { opacity: 1, transform: 'none' },
                ],
                {
                    duration: MORPH_MS,
                    delay: 30 * i,
                    easing: MORPH_EASE,
                    fill: 'backwards',
                },
            ),
        );
    }, [expanded]);
    return { bar, mic, hangUp };
}

function PhoneCallBar({
    glyph,
    expanded,
    title,
    titleIsContent,
    place,
    nameOf,
    onOpen,
    silenced,
    canShare,
}: {
    glyph: ReactNode;
    expanded: boolean;
    title: string;
    titleIsContent: boolean;
    place: { text: string; content: boolean };
    nameOf(id?: string): string;
    onOpen(): void;
    silenced?: string;
    canShare: boolean;
}) {
    const v = voice.use();
    const { platform } = useServices();
    const enter = useCallBarEntry();
    const { bar, mic, hangUp } = useMorph(expanded);
    const attach = useCallback(
        (el: HTMLDivElement | null) => {
            bar.current = el;
            enter(el);
        },
        [bar, enter],
    );
    const speaker = useSpeaker(v.channelId);
    const off = v.muted || v.deafened;
    const size = expanded ? 'h-[56px] w-[56px] rounded-[16px]' : 'h-[44px] w-[44px] rounded-[6px]';
    const control =
        'grid shrink-0 place-items-center border outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60';
    const toggleClass = (on: boolean, filled = false) =>
        on
            ? filled
                ? 'border-accent bg-accent text-accent-ink hover:brightness-110'
                : 'border-accent bg-bg text-accent hover:bg-bg-2'
            : 'border-line bg-bg text-fg hover:bg-bg-2';

    return (
        <div
            role="region"
            data-call-bar
            ref={attach}
            aria-label={s.region}
            className="relative shrink-0 overflow-hidden border-t-2 border-accent bg-accent/10 px-[2ch] pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
        >
            {expanded && (v.serverMuted || v.serverDeafened || v.error) && (
                <p
                    key="notice"
                    data-morph-in
                    className="mb-2 flex items-center gap-[1ch] rounded-box border border-warn px-[1.5ch] py-1.5 text-[0.9em] text-warn"
                >
                    {v.serverMuted || v.serverDeafened ? (
                        <>
                            <Icon boxed off name={v.serverDeafened ? 'headphones' : 'mic'} />
                            {v.serverDeafened ? sm.deafenedHint : sm.mutedHint}
                        </>
                    ) : (
                        <>
                            <span className="min-w-0 flex-1">{v.error}</span>
                            {v.error === MIC_UNAVAILABLE && (
                                <Button variant="ghost" onClick={() => void retryMic()}>
                                    {s.retryMic}
                                </Button>
                            )}
                            {v.error === MIC_BLOCKED && platform.openPrivacySettings && (
                                <Button
                                    variant="ghost"
                                    onClick={() => platform.openPrivacySettings?.('microphone')}
                                >
                                    {s.openSettings}
                                </Button>
                            )}
                        </>
                    )}
                </p>
            )}
            <div
                className={cn(
                    'flex items-center',
                    expanded ? 'justify-between gap-2 pb-1' : 'gap-[1.5ch]',
                )}
            >
                {!expanded && (
                    <button
                        key="info"
                        data-morph-in
                        type="button"
                        onClick={onOpen}
                        aria-label={s.open(title)}
                        className="flex min-h-[44px] min-w-0 flex-1 items-center gap-[1ch] rounded-[6px] text-left outline-none hover:bg-accent/10 focus-visible:bg-accent/15"
                    >
                        <span aria-hidden data-call-origin className="text-ok">
                            {glyph}
                        </span>
                        <span className="min-w-0">
                            <span className="block truncate font-bold text-accent">
                                <span className={cn(titleIsContent && 'petal-content')}>
                                    {title}
                                </span>
                            </span>
                            <span className="block truncate text-[0.9em] text-dim">
                                {v.status === 'connected' && v.since ? (
                                    <Elapsed since={v.since} />
                                ) : (
                                    <span className="text-warn">{s.status.joining}</span>
                                )}
                                {' · '}
                                {speaker ? (
                                    rich(s.speaking, {
                                        name: (
                                            <span className="petal-content text-ok">
                                                {nameOf(speaker)}
                                            </span>
                                        ),
                                    })
                                ) : (
                                    <span className={cn(place.content && 'petal-content')}>
                                        {place.text}
                                    </span>
                                )}
                            </span>
                        </span>
                    </button>
                )}
                <button
                    key="mic"
                    ref={mic}
                    type="button"
                    onClick={() => void toggleMute()}
                    disabled={!!silenced}
                    aria-label={silenced ?? (v.muted ? s.unmute : s.mute)}
                    aria-pressed={v.muted}
                    className={cn(
                        control,
                        size,
                        silenced
                            ? 'border-warn text-warn hover:bg-bg-2'
                            : toggleClass(expanded ? v.muted : off),
                    )}
                >
                    <Icon
                        boxed={!!silenced}
                        name={!expanded && v.deafened ? 'headphones' : 'mic'}
                        off={expanded ? v.muted : off}
                        className={expanded ? 'text-[22px]' : 'text-[18px]'}
                    />
                </button>
                {expanded && (
                    <>
                        <button
                            key="deafen"
                            data-morph-in
                            type="button"
                            onClick={() => void toggleDeafen()}
                            disabled={v.serverDeafened}
                            aria-label={v.deafened ? s.undeafen : s.deafen}
                            aria-pressed={v.deafened}
                            className={cn(control, size, toggleClass(v.deafened))}
                        >
                            <Icon
                                name="headphones"
                                off={v.deafened}
                                boxed={v.serverDeafened}
                                className="text-[22px]"
                            />
                        </button>
                        <button
                            key="camera"
                            data-morph-in
                            type="button"
                            onClick={() => void toggleCamera()}
                            aria-label={s.camera}
                            aria-pressed={!!v.local.camera}
                            className={cn(control, size, toggleClass(!!v.local.camera, true))}
                        >
                            <Icon name="camera" off={!v.local.camera} className="text-[22px]" />
                        </button>
                        {canShare && (
                            <button
                                key="screen"
                                data-morph-in
                                type="button"
                                onClick={() => void toggleScreen()}
                                aria-label={s.screen}
                                aria-pressed={!!v.local.screen}
                                className={cn(control, size, toggleClass(!!v.local.screen, true))}
                            >
                                <Icon name="screen" className="text-[22px]" />
                            </button>
                        )}
                    </>
                )}
                <button
                    key="leave"
                    ref={hangUp}
                    type="button"
                    onClick={(e) => leave(e.currentTarget)}
                    aria-label={s.leave}
                    className={cn(control, size, 'border-err bg-err text-bg hover:brightness-110')}
                >
                    <Icon name="leave" className={expanded ? 'text-[22px]' : 'text-[18px]'} />
                </button>
            </div>
        </div>
    );
}
