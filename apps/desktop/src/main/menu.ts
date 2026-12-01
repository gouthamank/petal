import { app, Menu, type MenuItemConstructorOptions as Item } from 'electron';
import { strings } from '@petal/strings';
import type { MenuAction } from '#desktop/shared';

const s = strings.desktop.menu;

// Reload and DevTools only exist in dev: a reload in a packaged build would drop the call for nothing.
export function installMenu(action: (action: MenuAction) => void) {
    const settings: Item = {
        label: s.settings,
        accelerator: 'CmdOrCtrl+,',
        click: () => action('settings'),
    };
    const appMenu: Item[] =
        process.platform === 'darwin'
            ? [
                  { label: s.about, click: () => action('about') },
                  { type: 'separator' },
                  settings,
                  { type: 'separator' },
                  { role: 'services' },
                  { type: 'separator' },
                  { role: 'hide' },
                  { role: 'hideOthers' },
                  { role: 'unhide' },
                  { type: 'separator' },
                  { role: 'quit' },
              ]
            : [settings, { role: 'quit' }];
    const devTools: Item[] = app.isPackaged
        ? []
        : [
              { role: 'reload' },
              { role: 'forceReload' },
              { role: 'toggleDevTools' },
              { type: 'separator' },
          ];
    const view: Item[] = [
        ...devTools,
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
    ];
    Menu.setApplicationMenu(
        Menu.buildFromTemplate([
            { label: strings.desktop.appName, submenu: appMenu },
            { role: 'editMenu' },
            { label: s.view, submenu: view },
            { role: 'windowMenu' },
        ]),
    );
}
