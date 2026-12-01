import { useNavigate, useParams } from '@tanstack/react-router';
import { strings } from '@petal/strings';
import { Button, cn, Kbd, Spinner, Tooltip } from '@petal/ui';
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

const s = strings.voice.bar;
const sm = strings.voice.moderation;

export function CallBar() {
    const v = voice.use();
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
                aria-pressed={on}
                aria-keyshortcuts={`Control+Shift+${callShortcuts[action].toUpperCase()}`}
            >
                {label}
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

    // Phones keep the controls for the call's own page; everywhere else one line links back to it.
    if (phone && viewing !== v.channelId) {
        return (
            <button
                type="button"
                onClick={openCall}
                aria-label={s.open(title)}
                className="flex w-full shrink-0 animate-rise items-center gap-[1ch] border-t-2 border-accent bg-accent/10 px-[2ch] py-2 text-left outline-none focus-visible:bg-accent/20"
            >
                <span aria-hidden className="text-accent">
                    ☏
                </span>
                <span className="shrink-0">
                    {v.status === 'connected' && v.since
                        ? rich(s.inCallFor, { time: <Elapsed since={v.since} /> })
                        : s.inCallJoining}
                </span>
                <span className="text-dim">·</span>
                <span className="min-w-0 truncate font-bold text-accent">
                    <span className={cn(call.title !== null && 'petal-content')}>{title}</span>
                    {call.place.text && (
                        <span
                            className={cn(
                                'font-normal text-dim',
                                call.place.content && 'petal-content',
                            )}
                        >
                            {' '}
                            {call.place.text}
                        </span>
                    )}
                </span>
                {(v.muted || v.deafened) && (
                    <span aria-hidden className="ml-auto shrink-0 text-warn">
                        {v.deafened ? '⊘' : '⊗'}
                    </span>
                )}
            </button>
        );
    }

    return (
        <div
            role="region"
            aria-label={s.region}
            className="flex shrink-0 animate-rise flex-wrap items-center gap-x-[2ch] gap-y-1 border-t-2 border-accent bg-accent/10 px-[1ch] py-1.5"
        >
            <button
                type="button"
                onClick={openCall}
                aria-label={s.open(title)}
                className="-mx-[0.5ch] flex min-w-0 items-center gap-[1ch] rounded-[3px] px-[0.5ch] text-left outline-none hover:bg-accent/15 focus-visible:bg-accent/15"
            >
                {v.status !== 'connected' && !phone && <Spinner />}
                <span className="truncate font-bold text-accent">
                    <span aria-hidden>{call.glyph}</span>{' '}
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
                    <span aria-hidden>⊗</span>{' '}
                    {v.serverDeafened ? sm.serverDeafened : sm.serverMuted}
                </span>
            )}
            <span
                className={cn(
                    phone
                        ? cn(
                              'grid w-full gap-x-[1ch] gap-y-1 [&_button]:w-full [&_button]:justify-center',
                              canShare ? 'grid-cols-2' : 'grid-cols-3',
                          )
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
                    'mute',
                    () => void toggleMute(),
                    true,
                    silenced,
                )}
                {toggle(
                    v.deafened,
                    v.deafened ? s.undeafen : s.deafen,
                    'deafen',
                    () => void toggleDeafen(),
                    true,
                    v.serverDeafened ? sm.deafenedHint : undefined,
                )}
                {toggle(!!v.local.camera, s.camera, 'camera', () => void toggleCamera())}
                {canShare &&
                    toggle(!!v.local.screen, s.screen, 'screen', () => void toggleScreen())}
                {!phone && toggle(inspecting, s.inspect, 'inspect', toggleInspector)}
                <span className={cn(phone && 'col-span-full')}>
                    <Button variant="danger" onClick={() => void leaveVoice()}>
                        {s.leave}
                    </Button>
                </span>
            </span>
        </div>
    );
}
