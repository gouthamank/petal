import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryHistory } from '@tanstack/react-router';
import { afterEach, describe, vi } from 'vitest';
import { fill, strings } from '@petal/strings';
import { Root } from '#app/Root';
import { createAppRouter } from '#app/router';
import { prefs, updatePrefs } from '#app/lib/prefs';
import { createServices } from '#app/lib/services';
import type { Platform } from '#app/platform/types';
import { ada, fakeApi, fakeAuth, platform, sockets } from '#app/test/fakes';

const s = strings.settings;

vi.mock('#app/lib/socket', async () => (await import('#app/test/fakes')).mockSocketModule());

afterEach(() =>
    updatePrefs({
        skin: 'tui',
        messageLayout: 'tree',
        themeMode: 'system',
        darkTheme: 'ink',
        lightTheme: 'paper',
    }),
);

function setup(path = '/?settings=profile', overrides: Partial<Platform> = {}) {
    const api = fakeApi({ 'GET /api/me': ada, 'GET /api/servers': [] });
    const services = createServices({ ...platform, ...overrides }, { api, auth: fakeAuth() });
    const router = createAppRouter(services, createMemoryHistory({ initialEntries: [path] }));
    render(<Root services={services} router={router} />);
    return router;
}

it('opens on profile and switches tabs through the url', async () => {
    const router = setup();
    const tabs = await screen.findByRole('tablist', { name: s.sections });
    expect(within(tabs).getByRole('tab', { name: s.tabs.profile })).toHaveAttribute(
        'aria-selected',
        'true',
    );
    expect(screen.getByRole('button', { name: s.account.signOut })).toBeInTheDocument();

    await userEvent.setup().click(within(tabs).getByRole('tab', { name: s.tabs.appearance }));
    await waitFor(() => expect(router.state.location.search).toEqual({ settings: 'appearance' }));
    expect(screen.queryByRole('button', { name: s.account.signOut })).not.toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: s.messages.layout })).toBeInTheDocument();
});

it('opens over the current page, keeps it underneath and closes back to it', async () => {
    const router = setup('/settings?tab=keys');
    await waitFor(() =>
        expect(router.state.location).toMatchObject({
            pathname: '/',
            search: { settings: 'keys' },
        }),
    );
    expect(await screen.findByRole('dialog', { name: s.title })).toBeInTheDocument();
    await userEvent.setup().keyboard('{Escape}');
    await waitFor(() => expect(router.state.location.search).toEqual({}));
    expect(screen.queryByRole('dialog', { name: s.title })).not.toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: strings.nav.label })).toBeInTheDocument();
});

it('picks a message layout from its preview card', async () => {
    setup('/?settings=appearance');
    const group = await screen.findByRole('radiogroup', { name: s.messages.layout });
    expect(within(group).getByRole('radio', { name: s.messages.layouts.tree })).toHaveAttribute(
        'aria-checked',
        'true',
    );
    const boxed = within(group).getByRole('radio', { name: s.messages.layouts.boxed });
    await userEvent.setup().click(boxed);
    expect(prefs.get().messageLayout).toBe('boxed');
    expect(boxed).toHaveAttribute('aria-checked', 'true');

    boxed.focus();
    await userEvent.setup().keyboard('{ArrowRight}');
    expect(prefs.get().messageLayout).toBe('inline');
});

it('switches theme mode and picks a theme for each scheme', async () => {
    setup('/?settings=appearance');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('radio', { name: new RegExp(s.theme.modes.light) }));
    const light = screen.getByRole('combobox', { name: s.theme.schemeTheme.light });
    await user.click(light);
    await user.click(await screen.findByRole('option', { name: s.theme.names.sand }));
    expect(document.documentElement.dataset.theme).toBe('sand');
    expect(light).toHaveTextContent(s.theme.names.sand);
    expect(screen.getByText(s.theme.inUse)).toBeInTheDocument();
    expect(screen.getByText(s.theme.usedWhenSwitched.dark)).toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: s.theme.schemeTheme.dark }));
    await user.click(await screen.findByRole('option', { name: s.theme.names.midnight }));
    expect(document.documentElement.dataset.theme).toBe('sand');
    await user.click(screen.getByRole('radio', { name: new RegExp(s.theme.modes.dark) }));
    expect(document.documentElement.dataset.theme).toBe('midnight');
});

it('shows the colour themes only for the tui style', async () => {
    setup('/?settings=appearance');
    const user = userEvent.setup();
    const style = await screen.findByRole('radiogroup', { name: s.theme.style });
    expect(
        within(style)
            .getAllByRole('radio')
            .map((r) => r.textContent),
    ).toEqual([
        expect.stringContaining(s.theme.styles.tui),
        expect.stringContaining(s.theme.styles.luna),
        expect.stringContaining(s.theme.styles.modern),
    ]);
    await user.click(within(style).getByRole('radio', { name: new RegExp(s.theme.styles.modern) }));
    expect(document.documentElement.dataset.skin).toBe('modern');
    expect(
        screen.queryByRole('combobox', { name: s.theme.schemeTheme.dark }),
    ).not.toBeInTheDocument();
    await user.click(within(style).getByRole('radio', { name: new RegExp(s.theme.styles.tui) }));
    expect(screen.getByRole('combobox', { name: s.theme.schemeTheme.dark })).toBeInTheDocument();
});

it('limits luna and modern to the layouts and options that apply to them', async () => {
    updatePrefs({ messageLayout: 'boxed' });
    setup('/?settings=appearance');
    const user = userEvent.setup();
    expect(await screen.findByRole('combobox', { name: s.text.font })).toBeInTheDocument();
    const style = screen.getByRole('radiogroup', { name: s.theme.style });
    await user.click(within(style).getByRole('radio', { name: new RegExp(s.theme.styles.luna) }));
    expect(screen.queryByRole('combobox', { name: s.text.font })).not.toBeInTheDocument();
    const layouts = screen.getByRole('radiogroup', { name: s.messages.layout });
    expect(
        within(layouts)
            .getAllByRole('radio')
            .map((r) => r.getAttribute('aria-label')),
    ).toEqual([s.messages.layouts.grouped, s.messages.layouts.inline]);
    expect(
        within(layouts).getByRole('radio', { name: s.messages.layouts.grouped }),
    ).toHaveAttribute('aria-checked', 'true');
    await user.click(within(style).getByRole('radio', { name: new RegExp(s.theme.styles.tui) }));
    expect(prefs.get().messageLayout).toBe('boxed');
});

it('shows the version, platform and a manual update check on the about tab', async () => {
    const check = vi.fn(async () => 'none' as const);
    const openExternal = vi.fn();
    setup('/?settings=about', {
        kind: 'desktop',
        version: '0.4.2',
        openExternal,
        updates: { onReady: () => () => {}, install: () => {}, check },
    });
    const user = userEvent.setup();
    expect(await screen.findByText('0.4.2')).toBeInTheDocument();
    expect(
        screen.getByText(`${s.about.platforms.desktop} · ${s.about.os.mac}`),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: s.about.check }));
    expect(check).toHaveBeenCalled();
    expect(await screen.findByText(s.about.results.none)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: s.about.bug }));
    expect(openExternal).toHaveBeenCalledWith(expect.stringContaining('/issues/new'));
});

it('hides the version and update check on the web', async () => {
    setup('/?settings=about');
    expect(
        await screen.findByText(`${s.about.platforms.web} · ${s.about.os.mac}`),
    ).toBeInTheDocument();
    expect(screen.queryByText(s.about.version)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: s.about.check })).not.toBeInTheDocument();
});

it('changes the username from the profile tab', async () => {
    let saved = '';
    const api = fakeApi({
        'GET /api/me': ada,
        'GET /api/servers': [],
        'GET /api/usernames/countess': { available: true },
        'PATCH /api/me': () => ({ ...ada, username: (saved = 'countess') }),
    });
    const services = createServices(platform, { api, auth: fakeAuth() });
    const router = createAppRouter(
        services,
        createMemoryHistory({ initialEntries: ['/?settings=profile'] }),
    );
    render(<Root services={services} router={router} />);
    const user = userEvent.setup();
    const field = await screen.findByLabelText(strings.auth.username.label);
    expect(field).toHaveValue('ada');
    await user.clear(field);
    await user.type(field, 'Countess');
    await screen.findByText(fill(strings.auth.username.available, { username: 'countess' }));
    const forms = screen.getAllByRole('button', { name: s.profile.save });
    await user.click(forms.find((b) => !b.hasAttribute('disabled'))!);
    await waitFor(() => expect(saved).toBe('countess'));
    expect(await screen.findByLabelText(strings.auth.username.label)).toHaveValue('countess');
});

it('saves privacy choices and unblocks people from the privacy tab', async () => {
    const calls: string[] = [];
    const blocked = [{ userId: 'u9', name: 'Mallory', username: 'mallory', image: null }];
    const api = fakeApi({
        'GET /api/me': ada,
        'GET /api/servers': [],
        'GET /api/blocks': () => [...blocked],
        'PATCH /api/me/privacy': () => {
            calls.push('privacy');
            return { ...ada, privacy: { ...ada.privacy, dmPolicy: 'friends' } };
        },
        'DELETE /api/blocks/u9': () => {
            calls.push('unblock');
            blocked.length = 0;
            return null;
        },
    });
    const services = createServices(platform, { api, auth: fakeAuth() });
    const router = createAppRouter(
        services,
        createMemoryHistory({ initialEntries: ['/?settings=privacy'] }),
    );
    render(<Root services={services} router={router} />);
    const user = userEvent.setup();
    const dm = await screen.findByRole('combobox', { name: s.privacy.dm });
    await user.click(dm);
    await user.click(await screen.findByRole('option', { name: s.privacy.dmOptions.friends }));
    await waitFor(() => expect(calls).toContain('privacy'));
    await waitFor(() => expect(dm).toHaveTextContent(s.privacy.dmOptions.friends));

    expect(screen.getByText('@mallory')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: s.privacy.unblock }));
    await waitFor(() => expect(screen.getByText(s.privacy.noBlocked)).toBeInTheDocument());
});

describe('device test', () => {
    const original = navigator.mediaDevices;
    afterEach(() => {
        Object.defineProperty(navigator, 'mediaDevices', { value: original, configurable: true });
        updatePrefs({
            micId: null,
            cameraId: null,
            noiseSuppression: 'off',
            gateAuto: true,
            gateThreshold: 0.4,
        });
    });

    function fakeMedia(getUserMedia: (c: MediaStreamConstraints) => Promise<MediaStream>) {
        Object.defineProperty(navigator, 'mediaDevices', {
            configurable: true,
            value: {
                getUserMedia: vi.fn(getUserMedia),
                enumerateDevices: vi.fn(async () => []),
                addEventListener: vi.fn(),
                removeEventListener: vi.fn(),
            },
        });
        return navigator.mediaDevices.getUserMedia as ReturnType<typeof vi.fn>;
    }

    const stream = (stop: () => void) =>
        ({
            getAudioTracks: () => [{ stop }],
            getTracks: () => [{ stop }],
        }) as unknown as MediaStream;

    it('opens the selected microphone and stops it on stop and when leaving the tab', async () => {
        updatePrefs({
            micId: 'mic-2',
            noiseSuppression: 'off',
            gateAuto: true,
            gateThreshold: 0.4,
        });
        const stop = vi.fn();
        const gum = fakeMedia(async () => stream(stop));
        const user = userEvent.setup();
        const router = setup('/?settings=voice');

        await user.click(await screen.findByRole('button', { name: s.voice.test.microphone }));
        await waitFor(() => expect(gum).toHaveBeenCalled());
        expect(gum.mock.calls[0]![0].audio.deviceId).toEqual({ exact: 'mic-2' });
        expect(await screen.findByRole('meter', { name: s.voice.test.level })).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: s.voice.test.stopMicrophone }));
        expect(stop).toHaveBeenCalledTimes(1);

        await user.click(screen.getByRole('button', { name: s.voice.test.microphone }));
        await waitFor(() => expect(gum).toHaveBeenCalledTimes(2));
        await router.navigate({ to: '/', search: { settings: 'profile' } });
        await waitFor(() => expect(stop).toHaveBeenCalledTimes(2));
    });

    const withMics = () =>
        Object.defineProperty(navigator, 'mediaDevices', {
            configurable: true,
            value: {
                getUserMedia: vi.fn(),
                enumerateDevices: vi.fn(async () => [
                    { kind: 'audioinput', deviceId: 'mic-1', label: 'Desk Mic', groupId: 'g' },
                    { kind: 'audioinput', deviceId: 'mic-2', label: 'Headset', groupId: 'g' },
                ]),
                addEventListener: vi.fn(),
                removeEventListener: vi.fn(),
            },
        });

    it('picks a device from the dropdown list', async () => {
        withMics();
        const user = userEvent.setup();
        setup('/?settings=voice');

        const picker = await screen.findByRole('combobox', { name: s.voice.microphone });
        expect(picker).toHaveTextContent(s.voice.systemDefault);
        await user.click(picker);
        await user.click(await screen.findByRole('option', { name: 'Headset' }));
        expect(prefs.get().micId).toBe('mic-2');
        expect(picker).toHaveTextContent('Headset');
    });

    it('opens a bottom sheet on touch screens', async () => {
        withMics();
        vi.stubGlobal('matchMedia', (query: string) => ({
            matches: query.includes('pointer: coarse'),
            media: query,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
        }));
        const user = userEvent.setup();
        setup('/?settings=voice');

        await user.click(await screen.findByRole('combobox', { name: s.voice.microphone }));
        const sheet = await screen.findByRole('dialog', { name: s.voice.microphone });
        await user.click(within(sheet).getByRole('option', { name: 'Desk Mic' }));
        expect(prefs.get().micId).toBe('mic-1');
        await waitFor(() =>
            expect(screen.queryByRole('dialog', { name: s.voice.microphone })).toBeNull(),
        );
        vi.unstubAllGlobals();
    });

    it('picks a noise suppression level and a manual sensitivity threshold', async () => {
        const user = userEvent.setup();
        setup('/?settings=voice');

        await user.click(await screen.findByRole('radio', { name: s.voice.suppression.standard }));
        expect(prefs.get().noiseSuppression).toBe('standard');

        expect(screen.queryByRole('slider', { name: s.voice.threshold })).toBeNull();
        await user.click(
            screen.getByRole('checkbox', { name: new RegExp(s.voice.sensitivityAuto) }),
        );
        expect(prefs.get().gateAuto).toBe(false);
        const slider = screen.getByRole('slider', { name: s.voice.threshold });
        fireEvent.change(slider, { target: { value: '0.7' } });
        expect(prefs.get().gateThreshold).toBe(0.7);
    });

    it('explains a blocked camera', async () => {
        fakeMedia(async () => {
            throw Object.assign(new Error('denied'), { name: 'NotAllowedError' });
        });
        const user = userEvent.setup();
        setup('/?settings=voice');

        await user.click(await screen.findByRole('button', { name: s.voice.test.camera }));
        expect(await screen.findByText(s.voice.test.cameraBlocked)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: s.voice.test.camera })).toBeInTheDocument();
    });
});

describe('notifications', () => {
    const original = globalThis.Notification;
    afterEach(() => {
        globalThis.Notification = original;
        updatePrefs({ notifications: true });
    });

    function fakeNotification(permission: NotificationPermission, answer: NotificationPermission) {
        const fake = {
            permission,
            requestPermission: vi.fn(async () => {
                fake.permission = answer;
                return answer;
            }),
        };
        globalThis.Notification = fake as unknown as typeof Notification;
        return fake;
    }

    it('asks the browser for permission from the notifications tab', async () => {
        const fake = fakeNotification('default', 'granted');
        const user = userEvent.setup();
        setup('/?settings=notifications');

        expect(await screen.findByText(s.notifications.ask)).toBeInTheDocument();
        expect(
            screen.getByRole('checkbox', { name: new RegExp(s.notifications.desktop) }),
        ).not.toBeChecked();
        await user.click(screen.getByRole('button', { name: s.notifications.allow }));

        expect(fake.requestPermission).toHaveBeenCalled();
        await waitFor(() => expect(screen.queryByText(s.notifications.ask)).toBeNull());
        expect(
            screen.getByRole('checkbox', { name: new RegExp(s.notifications.desktop) }),
        ).toBeChecked();
    });

    it('explains a browser block', async () => {
        fakeNotification('denied', 'denied');
        setup('/?settings=notifications');
        expect(await screen.findByText(s.notifications.blockedHelp)).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: s.notifications.allow })).toBeNull();
    });
});

describe('on a phone', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('opens the you screen from the avatar, with status, sections and sign out', async () => {
        vi.stubGlobal('matchMedia', (query: string) => ({
            matches: query.includes('(max-width: 640px)'),
            media: query,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
        }));
        const user = userEvent.setup();
        setup('/');
        await user.click(
            await screen.findByRole('button', { name: new RegExp(strings.dms.statusMenu.trigger) }),
        );
        expect(await screen.findByRole('heading', { name: s.you })).toBeInTheDocument();
        const status = screen.getByRole('radiogroup', { name: s.status });
        expect(within(status).getByRole('radio', { name: /Online/ })).toHaveAttribute(
            'aria-checked',
            'true',
        );
        await user.click(within(status).getByRole('radio', { name: /Do not disturb/ }));
        await waitFor(() =>
            expect(sockets.at(-1)!.emitted).toContainEqual(['presence:set', { status: 'dnd' }]),
        );
        expect(screen.getByRole('tab', { name: s.tabs.privacy })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: s.account.signOut })).toBeInTheDocument();

        await user.click(screen.getByRole('tab', { name: s.tabs.profile }));
        expect(await screen.findByText(s.profile.displayName)).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: s.account.signOut })).toBeNull();
    });

    it('shows the section list first and steps into a section and back', async () => {
        vi.stubGlobal('matchMedia', (query: string) => ({
            matches: query === '(max-width: 640px)',
            media: query,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
        }));
        const user = userEvent.setup();
        setup('/?settings=profile');

        await user.click(await screen.findByRole('tab', { name: s.tabs.notifications }));
        expect(
            await screen.findByText(s.notifications.desktop, { exact: false }),
        ).toBeInTheDocument();
        expect(screen.queryByRole('tab', { name: s.tabs.profile })).toBeNull();

        await user.click(screen.getByRole('button', { name: s.back }));
        expect(await screen.findByRole('tab', { name: s.tabs.profile })).toBeInTheDocument();
        expect(screen.queryByRole('tabpanel')).toBeNull();
    });
});

it('lists every shortcut on the keys tab, with no vim option', async () => {
    setup('/?settings=keys');
    const panel = await screen.findByRole('tabpanel');
    expect(await within(panel).findByText(strings.shell.keys.sections.message)).toBeInTheDocument();
    expect(within(panel).getByText('Ctrl+K')).toBeInTheDocument();
    expect(within(panel).getByText('Delete / Backspace')).toBeInTheDocument();
    expect(within(panel).getByText(strings.shell.keys.tileFull)).toBeInTheDocument();
    expect(within(panel).queryByRole('checkbox')).not.toBeInTheDocument();
});
