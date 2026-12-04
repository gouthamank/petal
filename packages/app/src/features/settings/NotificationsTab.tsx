import { strings } from '@petal/strings';
import { useEffect, useState } from 'react';
import { Button, Check } from '@petal/ui';
import { notificationsSupported, requestNotifications } from '#app/lib/notify';
import { prefs, updatePrefs } from '#app/lib/prefs';
import { useServices } from '#app/lib/services';
import { flash } from '#app/lib/status';
import { Section } from './Section';

const s = strings.settings;

export function NotificationsTab() {
    const p = prefs.use();
    const { platform } = useServices();
    const [permission, setPermission] = useState(() =>
        notificationsSupported() ? Notification.permission : 'denied',
    );
    useEffect(() => {
        let status: PermissionStatus | null = null;
        const sync = () => setPermission(Notification.permission);
        void navigator.permissions
            ?.query({ name: 'notifications' })
            .then((st) => {
                status = st;
                st.addEventListener('change', sync);
            })
            .catch(() => {});
        return () => status?.removeEventListener('change', sync);
    }, []);
    const ask = async () => {
        const granted = await requestNotifications();
        setPermission(notificationsSupported() ? Notification.permission : 'denied');
        return granted;
    };
    const toggle = async (on: boolean) => {
        if (on && platform.kind === 'web' && !(await ask()))
            return flash(s.notifications.blocked, 'error');
        updatePrefs({ notifications: on });
    };
    const web = platform.kind === 'web';
    return (
        <Section title={s.notifications.title} className="flex flex-col gap-1 max-[640px]:gap-2.5">
            <Check
                checked={p.notifications && permission === 'granted'}
                onChange={(on) => void toggle(on)}
            >
                {s.notifications.desktop}{' '}
                <span className="text-dim max-[640px]:block max-[640px]:text-[0.9em]">
                    <span className="max-[640px]:hidden">· </span>
                    {s.notifications.desktopNote}
                </span>
            </Check>
            {web && p.notifications && permission === 'default' && (
                <div className="flex flex-wrap items-center gap-x-[2ch] gap-y-1">
                    <span className="text-warn">{s.notifications.ask}</span>
                    <Button variant="primary" onClick={() => void ask()}>
                        {s.notifications.allow}
                    </Button>
                </div>
            )}
            {web && permission === 'denied' && (
                <p className="text-warn">{s.notifications.blockedHelp}</p>
            )}
            <Check
                checked={p.notificationContent}
                onChange={(notificationContent) => updatePrefs({ notificationContent })}
            >
                {s.notifications.content}
            </Check>
            <p className="text-dim">{s.notifications.dnd}</p>
        </Section>
    );
}
