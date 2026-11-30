import {
    useEffect,
    useRef,
    useState,
    type ChangeEvent,
    type ComponentProps,
    type FormEvent,
} from 'react';
import { useNavigate, useRouter } from '@tanstack/react-router';
import { AVATAR_MAX_BYTES, AVATAR_TYPES, type Me } from '@petal/protocol';
import {
    Avatar,
    Box,
    Button,
    Check,
    Choice,
    cn,
    Field,
    Input,
    Notice,
    Select,
    Spinner,
} from '@petal/ui';
import { useMediaDevices } from '#app/features/voice/devices';
import { keyLabel } from '#app/features/voice/usePushToTalk';
import { setPushToTalk } from '#app/voice/controller';
import { errorMessage } from '#app/lib/errors';
import { notificationsSupported, requestNotifications } from '#app/lib/notify';
import { fonts, prefs, updatePrefs } from '#app/lib/prefs';
import { meQuery } from '#app/lib/queries';
import { signOut } from '#app/lib/session';
import { useServices } from '#app/lib/services';
import { flash } from '#app/lib/status';
import { useMe } from '#app/features/shell/useMe';
import { activeRowClass, rowClass } from '#app/features/nav/NavPane';
import { settingsRoute, settingsTabs } from '#app/router';
import { MessageLayoutPicker } from './MessageLayoutPicker';
import { StylePicker } from './StylePicker';
import { ThemePicker } from './ThemePicker';

type SettingsTab = (typeof settingsTabs)[number];

function Section({
    title,
    ...props
}: Omit<ComponentProps<typeof Box>, 'title'> & { title: string }) {
    return <Box {...props} title={<span className="font-bold text-fg">{title}</span>} />;
}

const tabs: Array<{ value: SettingsTab; label: string; glyph: string }> = [
    { value: 'profile', label: 'profile', glyph: '@' },
    { value: 'appearance', label: 'appearance', glyph: '◐' },
    { value: 'voice', label: 'voice & video', glyph: '♪' },
    { value: 'notifications', label: 'notifications', glyph: '!' },
    { value: 'keys', label: 'keys', glyph: '⌨' },
];

function TabContent({ tab }: { tab: SettingsTab }) {
    switch (tab) {
        case 'profile':
            return (
                <>
                    <ProfileBox />
                    <AccountBox />
                </>
            );
        case 'appearance':
            return (
                <>
                    <Section title="theme" className="flex flex-col gap-4">
                        {import.meta.env.DEV && <StylePicker />}
                        <ThemePicker />
                    </Section>
                    <AppearanceBox />
                    <Section title="messages" className="flex flex-col gap-3">
                        <p className="text-dim">
                            how conversations are laid out in channels and DMs.
                        </p>
                        <MessageLayoutPicker />
                    </Section>
                </>
            );
        case 'voice':
            return <DevicesBox />;
        case 'notifications':
            return <NotificationsBox />;
        case 'keys':
            return <KeysBox />;
    }
}

export function SettingsPage() {
    const { tab = 'profile' } = settingsRoute.useSearch();
    const navigate = useNavigate({ from: '/settings' });

    return (
        <main className="flex min-w-0 flex-1 overflow-hidden">
            <div className="w-[24ch] shrink-0 border-r border-line py-3">
                <h1 className="px-[1ch] pb-3 font-bold">
                    <span className="text-accent">⚙</span> settings
                </h1>
                <div role="tablist" aria-orientation="vertical" aria-label="Settings sections">
                    {tabs.map((t) => (
                        <button
                            key={t.value}
                            type="button"
                            role="tab"
                            id={`settings-tab-${t.value}`}
                            aria-selected={t.value === tab}
                            aria-controls="settings-panel"
                            onClick={() =>
                                void navigate({ search: { tab: t.value }, replace: true })
                            }
                            className={cn(rowClass, 'w-full', t.value === tab && activeRowClass)}
                        >
                            <span className="w-[1ch] text-accent">{t.glyph}</span>
                            {t.label}
                        </button>
                    ))}
                </div>
            </div>
            <div
                role="tabpanel"
                id="settings-panel"
                aria-labelledby={`settings-tab-${tab}`}
                className="min-w-0 flex-1 overflow-y-auto"
            >
                <div
                    key={tab}
                    className="mx-auto flex max-w-[84ch] animate-view-in flex-col gap-7 px-[3ch] py-8"
                >
                    <TabContent tab={tab} />
                </div>
            </div>
        </main>
    );
}

function ProfileBox() {
    const { api, queryClient } = useServices();
    const me = useMe();
    const fileInput = useRef<HTMLInputElement>(null);
    const [name, setName] = useState(me.name);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const save = (updated: Me, text: string) => {
        queryClient.setQueryData(meQuery(api).queryKey, updated);
        flash(text, 'success');
    };

    const run = async (fn: () => Promise<Me>, text: string) => {
        setBusy(true);
        setError(null);
        try {
            save(await fn(), text);
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    const submitName = (e: FormEvent) => {
        e.preventDefault();
        void run(() => api.patch<Me>('/api/me', { name }), 'display name saved');
    };

    const uploadAvatar = (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        if (file.size > AVATAR_MAX_BYTES) {
            setError('avatar must be 2 MB or smaller.');
            return;
        }
        const form = new FormData();
        form.append('file', file);
        void run(() => api.post<Me>('/api/me/avatar', form), 'avatar updated');
    };

    return (
        <Section title="profile" className="flex flex-col gap-4">
            {error && <Notice tone="error">{error}</Notice>}
            <div className="flex items-center gap-[2ch]">
                <Avatar name={me.name} src={api.assetUrl(me.image)} size={48} />
                <div className="flex flex-col">
                    <Button onClick={() => fileInput.current?.click()} disabled={busy}>
                        change avatar
                    </Button>
                    <span className="text-dim">png, jpeg, webp or gif · up to 2 MB</span>
                </div>
                {busy && <Spinner />}
                <input
                    ref={fileInput}
                    type="file"
                    accept={AVATAR_TYPES.join(',')}
                    className="hidden"
                    onChange={uploadAvatar}
                />
            </div>
            <form onSubmit={submitName} className="flex items-end gap-[2ch]">
                <div className="flex-1">
                    <Field label="display name">
                        <Input
                            required
                            maxLength={32}
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                        />
                    </Field>
                </div>
                <Button
                    type="submit"
                    variant="primary"
                    disabled={busy || name.trim() === me.name}
                    className="pb-1.5"
                >
                    save
                </Button>
            </form>
            <Field label="email">
                <Input value={me.email} readOnly disabled />
            </Field>
        </Section>
    );
}

function AppearanceBox() {
    const p = prefs.use();
    return (
        <Section title="text" className="flex flex-col gap-3">
            <Field label="density">
                <Choice
                    label="Density"
                    value={p.density}
                    onChange={(density) => updatePrefs({ density })}
                    options={[
                        { value: 'cozy', label: 'cozy' },
                        { value: 'compact', label: 'compact' },
                        { value: 'dense', label: 'dense' },
                    ]}
                />
            </Field>
            {p.skin === 'tui' && (
                <Field label="font">
                    <Choice
                        label="Font"
                        value={p.font}
                        onChange={(font) => updatePrefs({ font })}
                        options={[...fonts]}
                    />
                </Field>
            )}
        </Section>
    );
}

function DevicesBox() {
    const p = prefs.use();
    const { mics, cameras, speakers } = useMediaDevices();
    const picker = (
        label: string,
        list: Array<{ id: string; label: string }>,
        value: string | null,
        key: 'micId' | 'cameraId' | 'speakerId',
    ) => (
        <Field label={label}>
            <Select
                value={value ?? ''}
                onChange={(e) => updatePrefs({ [key]: e.target.value || null })}
            >
                <option value="">system default</option>
                {list.map((d) => (
                    <option key={d.id} value={d.id}>
                        {d.label}
                    </option>
                ))}
            </Select>
        </Field>
    );
    return (
        <Section title="voice & video" className="flex flex-col gap-3">
            {picker('microphone', mics, p.micId, 'micId')}
            {picker('camera', cameras, p.cameraId, 'cameraId')}
            {speakers.length > 0 && picker('speaker', speakers, p.speakerId, 'speakerId')}
            <Check
                checked={p.noiseSuppression}
                onChange={(noiseSuppression) => updatePrefs({ noiseSuppression })}
            >
                noise suppression{' '}
                <span className="text-dim">
                    · rnnoise in an audio worklet, applies on next join
                </span>
            </Check>
            <PushToTalk />
            {!mics.length && (
                <p className="text-dim">
                    device names appear after you allow microphone access once.
                </p>
            )}
        </Section>
    );
}

function NotificationsBox() {
    const p = prefs.use();
    const { platform } = useServices();
    const [permission, setPermission] = useState(() =>
        notificationsSupported() ? Notification.permission : 'denied',
    );
    const toggle = async (on: boolean) => {
        if (on && platform.kind === 'web') {
            const granted = await requestNotifications();
            setPermission(notificationsSupported() ? Notification.permission : 'denied');
            if (!granted) return flash('notifications are blocked by the browser', 'error');
        }
        updatePrefs({ notifications: on });
    };
    return (
        <Section title="notifications" className="flex flex-col gap-1">
            <Check
                checked={p.notifications && permission === 'granted'}
                onChange={(on) => void toggle(on)}
            >
                desktop notifications{' '}
                <span className="text-dim">
                    · direct messages, mentions, calls and nudges while petal is in the background
                </span>
            </Check>
            <p className="text-dim">do not disturb silences them.</p>
            {platform.version && <p className="text-dim">petal {platform.version}</p>}
        </Section>
    );
}

function PushToTalk() {
    const p = prefs.use();
    const [listening, setListening] = useState(false);

    useEffect(() => {
        if (!listening) return;
        const pick = (e: KeyboardEvent) => {
            e.preventDefault();
            if (e.code !== 'Escape') updatePrefs({ pttKey: e.code });
            setListening(false);
        };
        window.addEventListener('keydown', pick, { once: true });
        return () => window.removeEventListener('keydown', pick);
    }, [listening]);

    return (
        <div className="flex flex-wrap items-center gap-x-[2ch]">
            <Check
                checked={p.pushToTalk}
                onChange={(pushToTalk) => {
                    updatePrefs({ pushToTalk });
                    void setPushToTalk(pushToTalk);
                }}
            >
                push to talk <span className="text-dim">· mic is live only while you hold</span>
            </Check>
            {p.pushToTalk && (
                <Button variant="ghost" onClick={() => setListening(true)}>
                    {listening ? 'press a key… (esc cancels)' : `key: ${keyLabel(p.pttKey)}`}
                </Button>
            )}
        </div>
    );
}

function KeysBox() {
    const p = prefs.use();
    return (
        <Section title="keys" className="flex flex-col gap-1">
            <Check checked={p.vimKeys} onChange={(vimKeys) => updatePrefs({ vimKeys })}>
                vim keys{' '}
                <span className="text-dim">
                    · j/k between channels, gg/G, NORMAL/INSERT in the status line
                </span>
            </Check>
            <p className="text-dim">press ? anywhere for the full list.</p>
        </Section>
    );
}

function AccountBox() {
    const services = useServices();
    const router = useRouter();
    return (
        <Section title="account">
            <Button variant="danger" onClick={() => void signOut(services, router)}>
                sign out
            </Button>
        </Section>
    );
}
