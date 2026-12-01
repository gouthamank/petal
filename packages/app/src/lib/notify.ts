import type { Platform } from '#app/platform/types';
import { prefs } from './prefs';

export interface Alert {
    title: string;
    body?: string;
    tag?: string;
    icon?: string | null;
    onClick?(): void;
}

const fallbackIcon = () =>
    new URL(`${import.meta.env.BASE_URL}apple-touch-icon.png`, location.href).href;

export const notificationsSupported = () => typeof Notification !== 'undefined';

export function notify(platform: Platform, alert: Alert): void {
    if (!prefs.get().notifications || !notificationsSupported()) return;
    if (document.hasFocus() || Notification.permission !== 'granted') return;
    const n = new Notification(alert.title, {
        body: alert.body,
        tag: alert.tag,
        icon: alert.icon ?? fallbackIcon(),
        // Without it a second message in the same conversation replaces the first silently.
        renotify: !!alert.tag,
    } as NotificationOptions);
    n.onclick = () => {
        platform.focusWindow?.();
        window.focus();
        alert.onClick?.();
        n.close();
    };
}

export async function requestNotifications(): Promise<boolean> {
    if (!notificationsSupported()) return false;
    if (Notification.permission === 'granted') return true;
    if (Notification.permission === 'denied') return false;
    return (await Notification.requestPermission()) === 'granted';
}
