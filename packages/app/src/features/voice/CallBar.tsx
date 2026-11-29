import { useQuery } from '@tanstack/react-query';
import { Button, cn, Spinner } from '@petal/ui';
import { serverQuery } from '../../lib/queries';
import { useServices } from '../../lib/services';
import {
    leaveVoice,
    toggleCamera,
    toggleDeafen,
    toggleMute,
    toggleScreen,
} from '../../voice/controller';
import { voice } from '../../voice/store';
import { inspectorOpen, toggleInspector } from '../../voice/ui';
import { DevicesMenu } from './DevicesMenu';

export function CallBar() {
    const { api } = useServices();
    const v = voice.use();
    const inspecting = inspectorOpen.use();
    const detail = useQuery({ ...serverQuery(api, v.serverId ?? ''), enabled: !!v.serverId }).data;
    if (v.status === 'idle' || v.status === 'error') return null;
    const channel = detail?.channels.find((c) => c.id === v.channelId);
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
                <span className="font-bold text-accent">♪ {channel?.name ?? 'voice'}</span>
                <span className="text-dim">
                    {detail?.server.name} · {v.status === 'connected' ? 'connected' : v.status}
                </span>
            </span>
            {v.error && <span className="text-warn">{v.error}</span>}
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
