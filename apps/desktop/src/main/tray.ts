import { Menu, nativeImage, Tray } from 'electron';
import { strings } from '@petal/strings';
import type { TrayAction, TrayState } from '#desktop/shared';
import { resource } from './resources';

const s = strings.desktop;

export function createTray(handlers: { show(): void; action(action: TrayAction): void }) {
    const image =
        process.platform === 'darwin'
            ? nativeImage.createFromPath(resource('tray-Template.png'))
            : nativeImage.createFromPath(resource('tray.png')).resize({ width: 16, height: 16 });
    if (process.platform === 'darwin') image.setTemplateImage(true);
    const tray = new Tray(image);
    tray.setToolTip(s.appName);
    let state: TrayState = { inCall: false, muted: false, deafened: false };

    const render = () => {
        tray.setContextMenu(
            Menu.buildFromTemplate([
                { label: s.tray.open, click: handlers.show },
                { type: 'separator' },
                {
                    label: s.tray.mute,
                    type: 'checkbox',
                    checked: state.muted,
                    enabled: state.inCall,
                    click: () => handlers.action('mute'),
                },
                {
                    label: s.tray.deafen,
                    type: 'checkbox',
                    checked: state.deafened,
                    enabled: state.inCall,
                    click: () => handlers.action('deafen'),
                },
                {
                    label: s.tray.leave,
                    enabled: state.inCall,
                    click: () => handlers.action('leave'),
                },
                { type: 'separator' },
                { label: s.tray.quit, role: 'quit' },
            ]),
        );
    };
    render();
    if (process.platform !== 'darwin') tray.on('click', handlers.show);

    return {
        setState(next: TrayState) {
            state = next;
            render();
        },
        destroy: () => tray.destroy(),
    };
}
