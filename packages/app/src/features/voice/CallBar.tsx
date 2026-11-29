import { Button, cn, Spinner } from '@petal/ui';
import {
    leaveVoice,
    toggleCamera,
    toggleDeafen,
    toggleMute,
    toggleScreen,
} from '#app/voice/controller';
import { MIC_BLOCKED } from '#app/voice/session';
import { voice } from '#app/voice/store';
import { useServices } from '#app/lib/services';
import { inspectorOpen, inspectorPopped, toggleInspector } from '#app/voice/ui';
import { DevicesMenu } from './DevicesMenu';
import { useCallInfo } from './useCallInfo';

export function CallBar() {
    const v = voice.use();
    const docked = inspectorOpen.use();
    const popped = inspectorPopped.use();
    const inspecting = docked || popped;
    const call = useCallInfo();
    const { platform } = useServices();
    if (v.status === 'idle' || v.status === 'error') return null;
    const toggle = (
        on: boolean,
        label: string,
        key: string,
        onClick: () => void,
        danger = false,
    ) => (
        <Button
            variant={on ? (danger ? 'danger' : 'primary') : 'default'}
            onClick={onClick}
            aria-pressed={on}
        >
            <span className="opacity-70">{key}</span>&nbsp;{label}
        </Button>
    );

    return (
        <div className="flex shrink-0 animate-rise flex-wrap items-center gap-x-[2ch] gap-y-1 border-t border-line px-[1ch] py-1">
            <span className="flex items-center gap-[1ch]">
                {v.status === 'connected' ? <span className="text-ok">●</span> : <Spinner />}
                <span className="font-bold text-accent">{call.title}</span>
                <span className="text-dim">
                    {call.place} · {v.status === 'connected' ? 'connected' : v.status}
                </span>
            </span>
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
                {toggle(v.muted, v.muted ? 'unmute' : 'mute', 'm', () => void toggleMute(), true)}
                {toggle(
                    v.deafened,
                    v.deafened ? 'undeafen' : 'deafen',
                    'd',
                    () => void toggleDeafen(),
                    true,
                )}
                {toggle(!!v.local.camera, 'camera', 'v', () => void toggleCamera())}
                {toggle(!!v.local.screen, 'screen', 's', () => void toggleScreen())}
                {toggle(inspecting, 'inspect', 'i', toggleInspector)}
                <DevicesMenu />
                <Button variant="danger" onClick={() => void leaveVoice()}>
                    leave
                </Button>
            </span>
        </div>
    );
}
