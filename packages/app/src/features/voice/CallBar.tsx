import { useNavigate } from '@tanstack/react-router';
import { Button, cn, Spinner, Tooltip } from '@petal/ui';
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
import { callShortcuts, shortcutLabel, type CallAction } from './shortcuts';
import { Elapsed } from './Elapsed';
import { useCallInfo } from './useCallInfo';
import { keyLabel } from './usePushToTalk';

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
    const toggle = (
        on: boolean,
        label: string,
        action: CallAction,
        onClick: () => void,
        danger = false,
    ) => (
        <Tooltip content={`${label} · ${shortcutLabel(action)}`}>
            <Button
                variant={on ? (danger ? 'danger' : 'primary') : 'default'}
                onClick={onClick}
                aria-pressed={on}
                aria-keyshortcuts={`Control+Shift+${callShortcuts[action].toUpperCase()}`}
            >
                {label}
            </Button>
        </Tooltip>
    );

    return (
        <div
            role="region"
            aria-label="Current call"
            className="flex shrink-0 animate-rise flex-wrap items-center gap-x-[2ch] gap-y-1 border-t-2 border-accent bg-accent/10 px-[1ch] py-1.5"
        >
            <button
                type="button"
                onClick={openCall}
                aria-label={`Open ${call.title.replace(/^[♪☏] /, '')}`}
                className="-mx-[0.5ch] flex min-w-0 items-center gap-[1ch] rounded-[3px] px-[0.5ch] text-left outline-none hover:bg-accent/15 focus-visible:bg-accent/15"
            >
                {v.status !== 'connected' && <Spinner />}
                <span className="truncate font-bold text-accent">{call.title}</span>
                {call.place && <span className="truncate text-dim">{call.place}</span>}
                <span className="text-dim">·</span>
                {v.status === 'connected' && v.since ? (
                    <span className="text-fg">
                        <Elapsed since={v.since} />
                    </span>
                ) : (
                    <span className="text-warn">{v.status}</span>
                )}
                {here > 0 && <span className="text-dim">· {here} in call</span>}
            </button>
            {v.error && (
                <span className="text-warn">
                    {v.error}
                    {v.error === MIC_BLOCKED && platform.openPrivacySettings && (
                        <Button
                            variant="ghost"
                            onClick={() => platform.openPrivacySettings?.('microphone')}
                        >
                            open settings
                        </Button>
                    )}
                </span>
            )}
            <span className={cn('ml-auto flex flex-wrap items-center gap-x-[2ch]')}>
                {ptt ? (
                    <span
                        aria-live="polite"
                        className={cn('px-[1ch]', v.muted ? 'text-dim' : 'bg-ok/20 text-ok')}
                    >
                        {v.muted ? `hold ${keyLabel(pttKey)} to talk` : '● talking'}
                    </span>
                ) : (
                    toggle(
                        v.muted,
                        v.muted ? 'unmute' : 'mute',
                        'mute',
                        () => void toggleMute(),
                        true,
                    )
                )}
                {toggle(
                    v.deafened,
                    v.deafened ? 'undeafen' : 'deafen',
                    'deafen',
                    () => void toggleDeafen(),
                    true,
                )}
                {toggle(!!v.local.camera, 'camera', 'camera', () => void toggleCamera())}
                {toggle(!!v.local.screen, 'screen', 'screen', () => void toggleScreen())}
                {toggle(inspecting, 'inspect', 'inspect', toggleInspector)}
                <DevicesMenu />
                <Button variant="danger" onClick={() => void leaveVoice()}>
                    leave
                </Button>
            </span>
        </div>
    );
}
