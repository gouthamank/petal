import { strings } from '@petal/strings';
import { cn, IconButton, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@petal/ui';
import { prefs, updatePrefs } from '#app/lib/prefs';
import { switchCamera, switchMic } from '#app/voice/controller';
import { useMediaDevices } from './devices';

const s = strings.voice.devices;

export function DevicesMenu() {
    const { mics, cameras, speakers } = useMediaDevices();
    const p = prefs.use();
    const section = (
        title: string,
        list: Array<{ id: string; label: string; named: boolean }>,
        current: string | null,
        pick: (id: string) => void,
    ) =>
        list.length > 0 && (
            <>
                <div className="px-[1ch] text-dim">── {title}</div>
                {list.map((d) => (
                    <MenuItem
                        key={d.id}
                        icon={d.id === current ? '●' : ' '}
                        onSelect={() => pick(d.id)}
                    >
                        <span className={cn('max-w-[40ch] truncate', d.named && 'petal-content')}>
                            {d.label}
                        </span>
                    </MenuItem>
                ))}
            </>
        );
    return (
        <Menu>
            <MenuTrigger asChild>
                <IconButton label={s.title}>
                    {s.title} <span aria-hidden>▾</span>
                </IconButton>
            </MenuTrigger>
            <MenuContent align="end">
                {section(s.microphone, mics, p.micId, (id) => {
                    updatePrefs({ micId: id });
                    void switchMic(id);
                })}
                {section(s.camera, cameras, p.cameraId, (id) => {
                    updatePrefs({ cameraId: id });
                    void switchCamera(id);
                })}
                {section(s.speaker, speakers, p.speakerId, (id) => updatePrefs({ speakerId: id }))}
                <MenuSeparator />
                <div className="px-[1ch] text-dim">── {s.noiseSuppression}</div>
                {(['off', 'standard', 'strong'] as const).map((level) => (
                    <MenuItem
                        key={level}
                        icon={p.noiseSuppression === level ? '●' : ' '}
                        onSelect={() => updatePrefs({ noiseSuppression: level })}
                    >
                        {strings.settings.voice.suppression[level]}
                    </MenuItem>
                ))}
            </MenuContent>
        </Menu>
    );
}
