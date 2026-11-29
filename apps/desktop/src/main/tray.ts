import { Menu, nativeImage, Tray } from 'electron';
import type { TrayAction, TrayState } from '#desktop/shared';
import { resource } from './resources';

export function createTray(handlers: { show(): void; action(action: TrayAction): void }) {
    const image =
        process.platform === 'darwin'
            ? nativeImage.createFromPath(resource('tray-Template.png'))
            : nativeImage.createFromPath(resource('tray.png')).resize({ width: 16, height: 16 });
    if (process.platform === 'darwin') image.setTemplateImage(true);
    const tray = new Tray(image);
    tray.setToolTip('Petal');
    let state: TrayState = { inCall: false, muted: false, deafened: false };

    const render = () => {
        tray.setContextMenu(
            Menu.buildFromTemplate([
                { label: 'Open Petal', click: handlers.show },
                { type: 'separator' },
                {
                    label: 'Mute',
                    type: 'checkbox',
                    checked: state.muted,
                    enabled: state.inCall,
                    click: () => handlers.action('mute'),
                },
                {
                    label: 'Deafen',
                    type: 'checkbox',
                    checked: state.deafened,
                    enabled: state.inCall,
                    click: () => handlers.action('deafen'),
                },
                {
                    label: 'Leave call',
                    enabled: state.inCall,
                    click: () => handlers.action('leave'),
                },
                { type: 'separator' },
                { label: 'Quit Petal', role: 'quit' },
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
