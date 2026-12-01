import {
    useEffect,
    useRef,
    useState,
    type ChangeEvent,
    type ComponentProps,
    type FormEvent,
    type ReactNode,
} from 'react';
import { useRouter } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
    activityPolicies,
    AVATAR_MAX_BYTES,
    AVATAR_TYPES,
    dmPolicies,
    friendRequestPolicies,
    type Me,
    type Privacy,
} from '@petal/protocol';
import { strings } from '@petal/strings';
import {
    Avatar,
    Box,
    Button,
    Check,
    Choice,
    cn,
    Field,
    Input,
    Kbd,
    Notice,
    Screen,
    Select,
    Spinner,
} from '@petal/ui';
import { useMediaDevices } from '#app/features/voice/devices';
import { CameraTest, MicTest, Sensitivity, SpeakerTest } from './DeviceTest';
import { keyLabel } from '#app/features/voice/usePushToTalk';
import { setPushToTalk } from '#app/voice/controller';
import type { UpdateCheck } from '#app/platform/types';
import { errorMessage } from '#app/lib/errors';
import { notificationsSupported, requestNotifications } from '#app/lib/notify';
import { fonts, prefs, updatePrefs } from '#app/lib/prefs';
import { links } from '#app/lib/links';
import { blocksQuery, friendActions } from '#app/lib/friends';
import { meQuery } from '#app/lib/queries';
import { Content, rich } from '#app/lib/rich';
import { signOut } from '#app/lib/session';
import { useServices } from '#app/lib/services';
import { flash } from '#app/lib/status';
import { useMe } from '#app/features/shell/useMe';
import { UsernameField, useUsernameCheck } from '#app/features/auth/UsernameField';
import { activeRowClass, rowClass } from '#app/features/nav/NavPane';
import { settingsTabs, type SettingsTab } from '#app/router';
import { useSettingsLayer } from '#app/lib/settings';
import { NO_KEYS, PHONE, useMediaQuery } from '#app/lib/media';
import { MessageLayoutPicker } from './MessageLayoutPicker';
import { StylePicker } from './StylePicker';
import { ThemePicker } from './ThemePicker';

const s = strings.settings;

function Section({
    title,
    ...props
}: Omit<ComponentProps<typeof Box>, 'title'> & { title: string }) {
    return <Box {...props} title={<span className="font-bold text-fg">{title}</span>} />;
}

const glyphs: Record<SettingsTab, string> = {
    profile: '@',
    appearance: '◐',
    voice: '♪',
    notifications: '!',
    privacy: '◎',
    keys: '⌨',
    about: 'i',
};

function TabContent({ tab }: { tab: SettingsTab }) {
    const p = prefs.use();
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
                    <Section title={s.theme.title} className="flex flex-col gap-4">
                        {import.meta.env.DEV && <StylePicker />}
                        <ThemePicker />
                    </Section>
                    <AppearanceBox />
                    <Section title={s.messages.title} className="flex flex-col gap-3">
                        <p className="text-dim">{s.messages.intro}</p>
                        <Check
                            checked={p.imagePreviews}
                            onChange={(imagePreviews) => updatePrefs({ imagePreviews })}
                        >
                            {s.messages.imagePreviews}{' '}
                            <span className="text-dim">· {s.messages.imagePreviewsNote}</span>
                        </Check>
                        <MessageLayoutPicker />
                    </Section>
                </>
            );
        case 'voice':
            return <DevicesBox />;
        case 'notifications':
            return <NotificationsBox />;
        case 'privacy':
            return <PrivacyBox />;
        case 'keys':
            return <KeysBox />;
        case 'about':
            return <AboutBox />;
    }
}

export function SettingsLayer() {
    const { tab, select, close } = useSettingsLayer();
    return (
        <Screen
            open={!!tab}
            onOpenChange={(open) => !open && close()}
            title={s.title}
            initialFocus={() => document.getElementById(`settings-tab-${tab}`)}
        >
            {tab && <SettingsBody tab={tab} select={select} close={close} />}
        </Screen>
    );
}

function SettingsBody({
    tab,
    select,
    close,
}: {
    tab: SettingsTab;
    select(tab: SettingsTab): void;
    close(): void;
}) {
    const phone = useMediaQuery(PHONE);
    const touch = useMediaQuery(NO_KEYS);
    const tabs = settingsTabs.filter((t) => !(touch && t === 'keys'));
    // Phones show one level at a time; opening on the default tab means "show me settings", so start at the list.
    const [listing, setListing] = useState(tab === 'profile');
    const showList = !phone || listing;
    const showPanel = !phone || !listing;
    const closeButton = (
        <button
            type="button"
            onClick={close}
            aria-label={`${strings.common.close} ${strings.common.keys.esc}`}
            className="petal-screen-close-btn relative text-dim outline-none hover:text-fg focus-visible:text-accent"
        >
            <span className="tui-only">
                <span aria-hidden>✕ </span>
                <Kbd>{strings.common.keys.esc}</Kbd>
            </span>
            <span aria-hidden className="skin-only">
                ✕
            </span>
        </button>
    );
    return (
        <main className="flex min-w-0 flex-1 overflow-hidden">
            {showList && (
                <div
                    className={cn(
                        'petal-sidebar shrink-0 py-3',
                        phone ? 'flex-1 animate-view-in' : 'w-[24ch] border-r border-line',
                    )}
                >
                    <div className="flex items-center justify-between px-[1ch] pb-3">
                        <h1 className="petal-screen-heading font-bold">
                            <span className="text-accent">⚙</span> {s.title}
                        </h1>
                        {phone && <span className="pr-[1ch]">{closeButton}</span>}
                    </div>
                    <div
                        role="tablist"
                        aria-orientation="vertical"
                        aria-label={s.sections}
                        className="petal-sidebar-body"
                    >
                        {tabs.map((t) => (
                            <button
                                key={t}
                                type="button"
                                role="tab"
                                id={`settings-tab-${t}`}
                                aria-selected={t === tab}
                                aria-controls="settings-panel"
                                onClick={() => {
                                    select(t);
                                    setListing(false);
                                }}
                                className={cn(
                                    rowClass,
                                    'w-full',
                                    phone ? 'min-h-12' : t === tab && activeRowClass,
                                )}
                            >
                                <span aria-hidden className="w-[1ch] text-accent">
                                    {glyphs[t]}
                                </span>
                                <span className="flex-1 text-left">{s.tabs[t]}</span>
                                {phone && (
                                    <span aria-hidden className="text-dim">
                                        ›
                                    </span>
                                )}
                            </button>
                        ))}
                    </div>
                </div>
            )}
            {showPanel && (
                <div
                    role="tabpanel"
                    id="settings-panel"
                    aria-labelledby={`settings-tab-${tab}`}
                    className="flex min-w-0 flex-1 flex-col overflow-y-auto"
                >
                    {phone ? (
                        <div className="sticky top-0 z-10 flex items-center gap-[2ch] border-b border-line bg-bg px-[2ch] py-3">
                            <button
                                type="button"
                                onClick={() => setListing(true)}
                                aria-label={s.back}
                                className="text-accent outline-none focus-visible:text-fg"
                            >
                                ‹
                            </button>
                            <span className="flex-1 font-bold">{s.tabs[tab]}</span>
                            {closeButton}
                        </div>
                    ) : (
                        <div className="petal-screen-close absolute top-3 right-[2ch] z-10">
                            {closeButton}
                        </div>
                    )}
                    <div
                        key={tab}
                        className={cn(
                            'mx-auto flex w-full max-w-[84ch] animate-view-in flex-col gap-7',
                            phone ? 'px-[2ch] py-5' : 'px-[3ch] py-8',
                        )}
                    >
                        <TabContent tab={tab} />
                    </div>
                </div>
            )}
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
        void run(() => api.patch<Me>('/api/me', { name }), s.profile.nameSaved);
    };

    const uploadAvatar = (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        if (file.size > AVATAR_MAX_BYTES) {
            setError(s.profile.avatarTooBig);
            return;
        }
        const form = new FormData();
        form.append('file', file);
        void run(() => api.post<Me>('/api/me/avatar', form), s.profile.avatarUpdated);
    };

    return (
        <Section title={s.profile.title} className="flex flex-col gap-4">
            {error && <Notice tone="error">{error}</Notice>}
            <div className="flex items-center gap-[2ch]">
                <Avatar name={me.name} src={api.assetUrl(me.image)} size={48} />
                <div className="flex flex-col items-start gap-1">
                    <Button onClick={() => fileInput.current?.click()} disabled={busy}>
                        {s.profile.changeAvatar}
                    </Button>
                    <span className="text-dim">{s.profile.avatarRules}</span>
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
            <form onSubmit={submitName}>
                <Field
                    label={s.profile.displayName}
                    aside={
                        <Button
                            type="submit"
                            variant="primary"
                            disabled={busy || name.trim() === me.name}
                        >
                            {s.profile.save}
                        </Button>
                    }
                >
                    <Input
                        required
                        maxLength={32}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                    />
                </Field>
            </form>
            <UsernameForm />
            <Field label={s.profile.email}>
                <Input value={me.email} readOnly disabled />
            </Field>
        </Section>
    );
}

function UsernameForm() {
    const { api, queryClient } = useServices();
    const me = useMe();
    const [username, setUsername] = useState(me.username);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const state = useUsernameCheck(username, me.username);
    const changed = username.trim().toLowerCase() !== me.username;

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            const updated = await api.patch<Me>('/api/me', { username: username.trim() });
            queryClient.setQueryData(meQuery(api).queryKey, updated);
            setUsername(updated.username);
            flash(s.profile.usernameSaved, 'success');
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    return (
        <form onSubmit={submit} className="flex flex-col gap-1">
            <UsernameField
                value={username}
                onChange={setUsername}
                state={state}
                hint={s.profile.usernameCooldown}
                aside={
                    <Button
                        type="submit"
                        variant="primary"
                        disabled={busy || !changed || state === 'taken' || state === 'invalid'}
                    >
                        {s.profile.save}
                    </Button>
                }
            />
            {error && <Notice tone="error">{error}</Notice>}
        </form>
    );
}

function AppearanceBox() {
    const p = prefs.use();
    return (
        <Section title={s.text.title} className="flex flex-col gap-3">
            <Field label={s.text.density}>
                <Choice
                    label={s.text.density}
                    value={p.density}
                    onChange={(density) => updatePrefs({ density })}
                    options={(['cozy', 'compact', 'dense'] as const).map((value) => ({
                        value,
                        label: s.text.densities[value],
                    }))}
                />
            </Field>
            {p.skin === 'tui' && (
                <Field label={s.text.font}>
                    <Select
                        label={s.text.font}
                        value={p.font}
                        onValueChange={(font) => updatePrefs({ font })}
                        options={fonts.map((value) => ({ value, label: s.text.fonts[value] }))}
                    />
                </Field>
            )}
        </Section>
    );
}

const suppressions = ['off', 'standard', 'strong'] as const;

function DevicesBox() {
    const p = prefs.use();
    const touch = useMediaQuery(NO_KEYS);
    const { mics, cameras, speakers } = useMediaDevices();
    const picker = (
        label: string,
        list: Array<{ id: string; label: string }>,
        value: string | null,
        key: 'micId' | 'cameraId' | 'speakerId',
        labelled = true,
    ) => {
        const select = (
            <Select
                label={label}
                value={value ?? ''}
                onValueChange={(id) => updatePrefs({ [key]: id || null })}
                options={[
                    { value: '', label: s.voice.systemDefault },
                    ...list.map((d) => ({ value: d.id, label: d.label, content: true })),
                ]}
            />
        );
        return labelled ? <Field label={label}>{select}</Field> : select;
    };
    return (
        <>
            <Section title={s.voice.sections.input} className="flex flex-col gap-3">
                {picker(s.voice.microphone, mics, p.micId, 'micId')}
                <MicTest />
                <Field label={s.voice.noiseSuppression}>
                    <Choice
                        label={s.voice.noiseSuppression}
                        value={p.noiseSuppression}
                        onChange={(noiseSuppression) => updatePrefs({ noiseSuppression })}
                        options={suppressions.map((value) => ({
                            value,
                            label: s.voice.suppression[value],
                        }))}
                    />
                </Field>
                <Field label={s.voice.sensitivity}>
                    <Sensitivity />
                </Field>
                {!touch && <PushToTalk />}
                {!mics.length && <p className="text-dim">{s.voice.devicesHint}</p>}
            </Section>
            <Section title={s.voice.sections.output} className="flex flex-col gap-3">
                {speakers.length > 0 && picker(s.voice.speaker, speakers, p.speakerId, 'speakerId')}
                <SpeakerTest />
            </Section>
            <Section title={s.voice.sections.camera} className="flex flex-col gap-3">
                {picker(s.voice.camera, cameras, p.cameraId, 'cameraId', false)}
                <CameraTest />
            </Section>
        </>
    );
}

function NotificationsBox() {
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
        <Section title={s.notifications.title} className="flex flex-col gap-1">
            <Check
                checked={p.notifications && permission === 'granted'}
                onChange={(on) => void toggle(on)}
            >
                {s.notifications.desktop}{' '}
                <span className="text-dim">· {s.notifications.desktopNote}</span>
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

function PushToTalk() {
    const p = prefs.use();
    const [listening, setListening] = useState(false);

    useEffect(() => {
        if (!listening) return;
        // Capture on window runs before the settings layer's own Esc handler, so Esc only cancels.
        const pick = (e: KeyboardEvent) => {
            e.preventDefault();
            e.stopPropagation();
            if (e.code !== 'Escape') updatePrefs({ pttKey: e.code });
            setListening(false);
        };
        window.addEventListener('keydown', pick, { once: true, capture: true });
        return () => window.removeEventListener('keydown', pick, { capture: true });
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
                {s.voice.pushToTalk} <span className="text-dim">· {s.voice.pushToTalkNote}</span>
            </Check>
            {p.pushToTalk && (
                <Button variant="ghost" onClick={() => setListening(true)}>
                    {listening
                        ? s.voice.pressKey
                        : rich(s.voice.key, { key: <Content>{keyLabel(p.pttKey)}</Content> })}
                </Button>
            )}
        </div>
    );
}

function PrivacyBox() {
    const { api, queryClient } = useServices();
    const me = useMe();
    const blocked = useQuery(blocksQuery(api)).data ?? [];
    const actions = friendActions(api, queryClient);
    const save = async (patch: Partial<Privacy>) => {
        try {
            const updated = await api.patch<Me>('/api/me/privacy', patch);
            queryClient.setQueryData(meQuery(api).queryKey, updated);
            flash(s.privacy.saved, 'success');
        } catch (err) {
            flash(errorMessage(err), 'error');
        }
    };
    const p = s.privacy;
    return (
        <>
            <Section title={p.title} className="flex flex-col gap-4">
                <Field label={p.dm} hint={p.dmHint}>
                    <Select
                        label={p.dm}
                        value={me.privacy.dmPolicy}
                        onValueChange={(dmPolicy) => void save({ dmPolicy })}
                        options={dmPolicies.map((value) => ({ value, label: p.dmOptions[value] }))}
                    />
                </Field>
                <Field label={p.requests}>
                    <Select
                        label={p.requests}
                        value={me.privacy.friendRequestPolicy}
                        onValueChange={(friendRequestPolicy) => void save({ friendRequestPolicy })}
                        options={friendRequestPolicies.map((value) => ({
                            value,
                            label: p.requestOptions[value],
                        }))}
                    />
                </Field>
                <Field label={p.activity} hint={p.activityHint}>
                    <Select
                        label={p.activity}
                        value={me.privacy.activityPolicy}
                        onValueChange={(activityPolicy) => void save({ activityPolicy })}
                        options={activityPolicies.map((value) => ({
                            value,
                            label: p.activityOptions[value],
                        }))}
                    />
                </Field>
            </Section>
            <Section title={p.blocked} className="flex flex-col gap-1">
                {blocked.length === 0 && <p className="text-dim">{p.noBlocked}</p>}
                {blocked.map((b) => (
                    <div key={b.userId} className="flex items-center gap-[1ch]">
                        <Avatar name={b.name} src={api.assetUrl(b.image)} size={20} />
                        <span className="petal-content truncate">{b.name}</span>
                        <span className="petal-content truncate text-dim">@{b.username}</span>
                        <Button
                            variant="ghost"
                            className="ml-auto"
                            onClick={() =>
                                void actions
                                    .unblock(b.userId)
                                    .catch((err: unknown) => flash(errorMessage(err), 'error'))
                            }
                        >
                            {p.unblock}
                        </Button>
                    </div>
                ))}
            </Section>
        </>
    );
}

function KeysBox() {
    const p = prefs.use();
    return (
        <Section title={s.keys.title} className="flex flex-col gap-1">
            <Check checked={p.vimKeys} onChange={(vimKeys) => updatePrefs({ vimKeys })}>
                {s.keys.vim}{' '}
                <span className="text-dim">
                    ·{' '}
                    {rich(s.keys.vimNote, {
                        jk: <Content>j/k</Content>,
                        ends: <Content>gg/G</Content>,
                        modes: <Content>NORMAL/INSERT</Content>,
                    })}
                </span>
            </Check>
            <p className="text-dim">{s.keys.help}</p>
        </Section>
    );
}

function AboutBox() {
    const { platform } = useServices();
    const [result, setResult] = useState<UpdateCheck | 'checking' | null>(null);
    const check = async () => {
        setResult('checking');
        setResult((await platform.updates?.check()) ?? 'disabled');
    };
    const row = (label: string, value: ReactNode) => (
        <>
            <span className="text-dim">{label}</span>
            <span>{value}</span>
        </>
    );
    const kind = s.about.platforms[platform.kind];
    return (
        <>
            <Section title={s.about.title} className="flex flex-col gap-3">
                <p>
                    <b>{s.about.app}</b> <span className="text-dim">· {s.about.tagline}</span>
                </p>
                <div className="grid grid-cols-[14ch_1fr] gap-x-[2ch] gap-y-1">
                    {platform.version
                        ? row(s.about.version, <Content>{platform.version}</Content>)
                        : platform.kind === 'desktop' &&
                          row(s.about.version, s.about.unknownVersion)}
                    {row(
                        s.about.platform,
                        platform.os === 'unknown' ? kind : `${kind} · ${s.about.os[platform.os]}`,
                    )}
                </div>
            </Section>
            {platform.updates && (
                <Section title={s.about.updates} className="flex flex-col items-start gap-2">
                    <Button onClick={() => void check()} disabled={result === 'checking'}>
                        {result === 'checking' ? s.about.checking : s.about.check}
                    </Button>
                    {result && result !== 'checking' && (
                        <p className="text-dim" aria-live="polite">
                            {s.about.results[result]}
                        </p>
                    )}
                </Section>
            )}
            <Section title={s.about.links} className="flex flex-wrap gap-x-[3ch] gap-y-1">
                <Button variant="ghost" onClick={() => platform.openExternal(links.source)}>
                    {s.about.source}
                </Button>
                <Button variant="ghost" onClick={() => platform.openExternal(links.bug)}>
                    {s.about.bug}
                </Button>
            </Section>
        </>
    );
}

function AccountBox() {
    const services = useServices();
    const router = useRouter();
    return (
        <Section title={s.account.title}>
            <Button variant="danger" onClick={() => void signOut(services, router)}>
                {s.account.signOut}
            </Button>
        </Section>
    );
}
