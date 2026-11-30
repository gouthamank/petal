import { useNavigate } from '@tanstack/react-router';
import { strings } from '@petal/strings';
import { Button, cn, Kbd, Spinner, Tooltip } from '@petal/ui';
import {
    leaveVoice,
    toggleCamera,
    toggleDeafen,
    toggleMute,
    toggleScreen,
} from '#app/voice/controller';
import { MIC_BLOCKED } from '#app/voice/session';
import { participants, voice } from '#app/voice/store';
import { useServices } from '#app/lib/services';
import { inspectorOpen, inspectorPopped, toggleInspector } from '#app/voice/ui';
import { DevicesMenu } from './DevicesMenu';
import { prefs } from '#app/lib/prefs';
import { Content, rich } from '#app/lib/rich';
import { callShortcuts, shortcutLabel, type CallAction } from './shortcuts';
import { Elapsed } from './Elapsed';
import { useCallInfo } from './useCallInfo';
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
                {v.status !== 'connected' && <Spinner />}
                <span className="truncate font-bold text-accent">
                    <span aria-hidden>{call.glyph}</span>{' '}
                    <span className={cn(call.title !== null && 'petal-content')}>{title}</span>
                </span>
                {call.place.text && (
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
                ) : (
                    <span className="text-warn">{s.status[v.status]}</span>
                )}
                {here > 0 && <span className="text-dim">· {s.inCall(here)}</span>}
            </button>
            {v.error && (
                <span className="text-warn">
                    {v.error}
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
            <span className={cn('ml-auto flex flex-wrap items-center gap-x-[2ch]')}>
                {ptt && !silenced ? (
                    <span
                        aria-live="polite"
                        className={cn('px-[1ch]', v.muted ? 'text-dim' : 'bg-ok/20 text-ok')}
                    >
                        {v.muted ? (
                            rich(s.holdToTalk, { key: <Content>{keyLabel(pttKey)}</Content> })
                        ) : (
                            <>
                                <span aria-hidden>●</span> {s.talking}
                            </>
                        )}
                    </span>
                ) : (
                    toggle(
                        v.muted,
                        v.muted ? s.unmute : s.mute,
                        'mute',
                        () => void toggleMute(),
                        true,
                        silenced,
                    )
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
                {toggle(!!v.local.screen, s.screen, 'screen', () => void toggleScreen())}
                {toggle(inspecting, s.inspect, 'inspect', toggleInspector)}
                <DevicesMenu />
                <Button variant="danger" onClick={() => void leaveVoice()}>
                    {s.leave}
                </Button>
            </span>
        </div>
    );
}
