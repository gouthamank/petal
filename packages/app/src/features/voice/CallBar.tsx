import { useEffect, useState } from 'react';
import { useNavigate, useParams } from '@tanstack/react-router';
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
import { MIC_BLOCKED, MIC_UNAVAILABLE } from '#app/voice/session';
import { participants, voice } from '#app/voice/store';
import { useServices } from '#app/lib/services';
import { inspectorOpen, inspectorPopped, toggleInspector } from '#app/voice/ui';
import { prefs } from '#app/lib/prefs';
import { Content, rich } from '#app/lib/rich';
import { callShortcuts, shortcutLabel, type CallAction } from './shortcuts';
import { Elapsed } from './Elapsed';
import { useCallInfo } from './useCallInfo';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { keyLabel } from './usePushToTalk';
import { playLeaveRipple, resetCallBarEntry, useCallBarEntry } from './callBarMotion';
import { watchSpeaking } from '#app/voice/levels';
import { useMe } from '#app/features/shell/useMe';

const s = strings.voice.bar;
const sm = strings.voice.moderation;

const leave = (button: HTMLElement) => {
    playLeaveRipple(button);
    void leaveVoice();
};

export function CallBar() {
    const v = voice.use();
    const enter = useCallBarEntry();
    const ended = v.status === 'idle' || v.status === 'error';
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
    const openCall = () => {
        const { channelId, serverId } = voice.get();
        if (!channelId) return;
        if (serverId) {
            void navigate({ to: '/servers/$serverId/$channelId', params: { serverId, channelId } });
        } else {
            void navigate({ to: '/dm/$channelId', params: { channelId } });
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
                aria-keyshortcuts={`Control+Shift+${callShortcuts[action].toUpperCase()}`}
            >
                <Icon name={icon} off={off} boxed={!!locked} large />
            </Button>
        );
        return (
            <Tooltip
                content={
                    locked ?? (
                        <>
                            {label} · <Kbd>{shortcutLabel(action)}</Kbd>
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

    // Phones keep the controls for the call's own page; everywhere else a dock links back to it.
    if (phone && viewing !== v.channelId) {
        return (
            <PhoneDock
                title={title}
                titleIsContent={call.title !== null}
                place={call.place}
                nameOf={call.name}
                onOpen={openCall}
                silenced={silenced}
            />
        );
    }

    return (
        <div
            role="region"
            data-call-bar
            ref={enter}
            aria-label={s.region}
            className="relative flex shrink-0 flex-wrap items-center gap-x-[2ch] gap-y-1 border-t-2 border-accent bg-accent/10 px-[1ch] py-1.5"
        >
            <button
                type="button"
                onClick={openCall}
                aria-label={s.open(title)}
                className="-mx-[0.5ch] flex min-w-0 items-center gap-[1ch] rounded-[3px] px-[0.5ch] text-left outline-none hover:bg-accent/15 focus-visible:bg-accent/15"
            >
                {v.status !== 'connected' && !phone && <Spinner />}
                <span className="truncate font-bold text-accent">
                    <span aria-hidden data-call-origin>
                        {call.glyph}
                    </span>{' '}
                    <span className={cn(call.title !== null && 'petal-content')}>{title}</span>
                </span>
                {call.place.text && !phone && (
                    <span
                        className={cn('truncate text-dim', call.place.content && 'petal-content')}
                    >
                        {call.place.text}
                    </span>
                )}
                <span className="text-dim">·</span>
                {v.status === 'connected' && v.since ? (
                    <span className="text-fg">
                        <Elapsed since={v.since} />
                    </span>
                ) : phone ? null : (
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
            <span
                className={cn(
                    phone
                        ? 'grid w-full auto-cols-fr grid-flow-col gap-x-[1ch] [&_button]:min-h-[44px] [&_button]:w-full'
                        : 'ml-auto flex flex-wrap items-center gap-x-[2ch]',
                )}
            >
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
                {!phone &&
                    toggle(inspecting, s.inspect, 'inspect', undefined, 'inspect', toggleInspector)}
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

function PhoneDock({
    title,
    titleIsContent,
    place,
    nameOf,
    onOpen,
    silenced,
}: {
    title: string;
    titleIsContent: boolean;
    place: { text: string; content: boolean };
    nameOf(id?: string): string;
    onOpen(): void;
    silenced?: string;
}) {
    const v = voice.use();
    const enter = useCallBarEntry();
    const speaker = useSpeaker(v.channelId);
    const off = v.muted || v.deafened;
    const square =
        'grid h-[44px] w-[44px] shrink-0 place-items-center rounded-[6px] border outline-none focus-visible:ring-2 focus-visible:ring-accent';
    return (
        <div
            role="region"
            data-call-bar
            ref={enter}
            aria-label={s.region}
            className="relative flex shrink-0 items-center gap-[1.5ch] border-t-2 border-accent bg-accent/10 px-[2ch] pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
        >
            <button
                type="button"
                onClick={onOpen}
                aria-label={s.open(title)}
                className="flex min-h-[44px] min-w-0 flex-1 items-center gap-[1ch] text-left outline-none focus-visible:bg-accent/15"
            >
                <span aria-hidden data-call-origin className="text-ok">
                    ♪
                </span>
                <span className="min-w-0">
                    <span className="block truncate font-bold text-accent">
                        <span className={cn(titleIsContent && 'petal-content')}>{title}</span>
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
                                    <span className="petal-content text-ok">{nameOf(speaker)}</span>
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
            <button
                type="button"
                onClick={() => void toggleMute()}
                disabled={!!silenced}
                aria-label={silenced ?? (v.muted ? s.unmute : s.mute)}
                aria-pressed={v.muted}
                className={cn(
                    square,
                    off ? 'border-accent text-accent' : 'border-line bg-bg text-fg',
                    silenced && 'opacity-50',
                )}
            >
                <Icon
                    boxed={!!silenced}
                    name={v.deafened ? 'headphones' : 'mic'}
                    off={off}
                    className="text-[18px]"
                />
            </button>
            <button
                type="button"
                onClick={(e) => leave(e.currentTarget)}
                aria-label={s.leave}
                className={cn(square, 'border-err bg-err text-bg')}
            >
                <span aria-hidden>✕</span>
            </button>
        </div>
    );
}
