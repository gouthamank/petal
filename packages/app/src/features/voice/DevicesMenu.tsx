import { IconButton, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@petal/ui';
import { prefs, updatePrefs } from '../../lib/prefs';
import { switchCamera, switchMic } from '../../voice/controller';
import { useMediaDevices } from './devices';

export function DevicesMenu() {
    const { mics, cameras, speakers } = useMediaDevices();
    const p = prefs.use();
    const section = (
        title: string,
        list: Array<{ id: string; label: string }>,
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
                        <span className="max-w-[40ch] truncate">{d.label}</span>
                    </MenuItem>
                ))}
            </>
        );
    return (
        <Menu>
            <MenuTrigger asChild>
                <IconButton label="Devices">devices ▾</IconButton>
            </MenuTrigger>
            <MenuContent align="end">
                {section('microphone', mics, p.micId, (id) => {
                    updatePrefs({ micId: id });
                    void switchMic(id);
                })}
                {section('camera', cameras, p.cameraId, (id) => {
                    updatePrefs({ cameraId: id });
                    void switchCamera(id);
                })}
                {section('speaker', speakers, p.speakerId, (id) => updatePrefs({ speakerId: id }))}
                <MenuSeparator />
                <MenuItem
                    icon={p.noiseSuppression ? '[x]' : '[ ]'}
                    onSelect={() => updatePrefs({ noiseSuppression: !p.noiseSuppression })}
                >
                    noise suppression (next join)
                </MenuItem>
            </MenuContent>
        </Menu>
    );
}
