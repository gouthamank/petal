import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryHistory } from '@tanstack/react-router';
import { afterEach, beforeEach, vi } from 'vitest';
import type { ChannelRead, Dm, Message } from '@petal/protocol';
import { strings } from '@petal/strings';
import { Root } from '#app/Root';
import { createAppRouter } from '#app/router';
import { updatePrefs } from '#app/lib/prefs';
import { createServices } from '#app/lib/services';
import { status } from '#app/lib/status';
import { updateReady } from '#app/lib/updates';
import type {
    MenuAction,
    Platform,
    ScreenPick,
    ScreenPickRequest,
    TrayAction,
} from '#app/platform/types';
import { inspectorPopped, popOutInspector } from '#app/voice/ui';
import {
    ada,
    fakeApi,
    fakeAuth,
    platform as basePlatform,
    serverDetail,
    sockets,
    type Routes,
} from '#app/test/fakes';

vi.mock('#app/lib/socket', async () => (await import('#app/test/fakes')).mockSocketModule());
vi.mock('#app/voice/controller', async (orig) => ({
    ...(await orig<typeof import('#app/voice/controller')>()),
    toggleMute: vi.fn(async () => {}),
    toggleDeafen: vi.fn(async () => {}),
    leaveVoice: vi.fn(async () => {}),
}));
const controller = await import('#app/voice/controller');

const june = { userId: 'u2', name: 'June', username: 'june', image: null };
const me = { userId: ada.id, name: ada.name, username: ada.username, image: null };
const dm: Dm = {
    id: 'd1',
    kind: 'dm',
    name: null,
    participants: [me, june],
    lastMessageId: '01900000000002',
    lastReadId: '01900000000001',
    activeAt: '2026-01-02T00:00:00.000Z',
    preview: null,
};
const server = { id: 's1', name: 'Garden', icon: null, ownerId: 'o' };
const reads: ChannelRead[] = [
    { channelId: 'c1', lastReadId: null, lastMessageId: '01900000000003', mentionCount: 2 },
];

const message = (extra: Partial<Message> = {}): Message => ({
    id: '01900000000009',
    channelId: 'd1',
    threadId: null,
    thread: null,
    authorId: 'u2',
    authorName: 'June',
    authorImage: null,
    content: `hi <@${ada.id}>`,
    replyTo: null,
    mentions: [ada.id],
    attachments: [],
    reactions: [],
    editedAt: null,
    deletedAt: null,
    createdAt: '2026-01-04T00:00:00.000Z',
    ...extra,
});

interface Hooks {
    pick?: (r: ScreenPickRequest) => Promise<ScreenPick | null>;
    tray?: (a: TrayAction) => void;
    idle?: (idle: boolean) => void;
    update?: (version: string) => void;
    menu?: (action: MenuAction) => void;
}

function setup(routes: Routes = {}) {
    const hooks: Hooks = {};
    const platform: Platform = {
        ...basePlatform,
        kind: 'desktop',
        version: '0.6.0',
        focusWindow: vi.fn(),
        setBadge: vi.fn(),
        openPrivacySettings: vi.fn(),
        onScreenPick: (handler) => {
            hooks.pick = handler;
            return () => {};
        },
        tray: {
            setState: vi.fn(),
            onAction: (l) => {
                hooks.tray = l;
                return () => {};
            },
        },
        onMenuAction: (l) => {
            hooks.menu = l;
            return () => {};
        },
        onIdleChange: (l) => {
            hooks.idle = l;
            return () => {};
        },
        updates: {
            onReady: (l) => {
                hooks.update = l;
                return () => {};
            },
            install: vi.fn(),
            check: vi.fn(async () => 'none' as const),
        },
    };
    const api = fakeApi({
        'GET /api/me': ada,
        'GET /api/servers': [server],
        'GET /api/servers/s1': serverDetail(server, [
            { id: 'c1', serverId: 's1', type: 'text', name: 'general', topic: null, position: 0 },
        ]),
        'GET /api/servers/s1/reads': reads,
        'GET /api/dms': [dm],
        ...routes,
    });
    const services = createServices(platform, { api, auth: fakeAuth() });
    const router = createAppRouter(services, createMemoryHistory({ initialEntries: ['/'] }));
    render(<Root services={services} router={router} />);
    return { platform, hooks, router };
}

const ready = () => screen.findByRole('navigation', { name: strings.nav.label });

afterEach(() => {
    status.set(null);
    updateReady.set(null);
    inspectorPopped.set(false);
    vi.unstubAllGlobals();
});

it('badges unread mentions plus unread conversations', async () => {
    const { platform } = setup();
    await ready();
    await waitFor(() => expect(platform.setBadge).toHaveBeenLastCalledWith(3));
});

it('picks a screen source and reports cancel as null', async () => {
    const { hooks, platform } = setup();
    await ready();
    const request: ScreenPickRequest = {
        sources: [
            {
                id: 'screen:1',
                name: 'Entire screen',
                kind: 'screen',
                thumbnail: 'data:,',
                icon: null,
            },
            { id: 'window:7', name: 'Notes', kind: 'window', thumbnail: 'data:,', icon: null },
        ],
        audio: true,
        permission: 'denied',
    };
    const user = userEvent.setup();

    let result!: Promise<ScreenPick | null>;
    act(() => void (result = hooks.pick!(request)));
    const dialog = await screen.findByRole('dialog', { name: strings.voice.picker.title });
    await user.click(
        within(dialog).getByRole('button', { name: strings.voice.picker.openSettings }),
    );
    expect(platform.openPrivacySettings).toHaveBeenCalledWith('screen');
    await user.click(within(dialog).getByRole('tab', { name: strings.voice.picker.windows }));
    await user.click(within(dialog).getByRole('option', { name: /Notes/ }));
    await user.click(
        within(dialog).getByRole('checkbox', { name: strings.voice.picker.systemAudio }),
    );
    await user.click(within(dialog).getByRole('button', { name: strings.voice.picker.share }));
    await expect(result).resolves.toEqual({ sourceId: 'window:7', audio: true });

    act(() => void (result = hooks.pick!(request)));
    const again = await screen.findByRole('dialog', { name: strings.voice.picker.title });
    await user.click(within(again).getByRole('button', { name: strings.common.cancel }));
    await expect(result).resolves.toBeNull();
});

it('syncs call state to the tray and runs tray actions', async () => {
    const { hooks, platform } = setup();
    await ready();
    expect(platform.tray!.setState).toHaveBeenCalledWith({
        inCall: false,
        muted: false,
        deafened: false,
    });
    act(() => hooks.tray!('mute'));
    act(() => hooks.tray!('leave'));
    expect(controller.toggleMute).toHaveBeenCalled();
    expect(controller.leaveVoice).toHaveBeenCalled();
});

it('opens settings and about from the app menu', async () => {
    const { hooks, router } = setup();
    await ready();
    act(() => hooks.menu!('about'));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ settings: 'about' }));
    act(() => hooks.menu!('settings'));
    await waitFor(() =>
        expect(router.state.location.search).toMatchObject({ settings: 'profile' }),
    );
});

it('reports os idle to the server', async () => {
    const { hooks } = setup();
    await ready();
    act(() => hooks.idle!(true));
    expect(sockets.at(-1)!.emitted).toContainEqual(['presence:idle', { idle: true }]);
});

it('offers a downloaded update in the status line', async () => {
    const { hooks, platform } = setup();
    await ready();
    act(() => hooks.update!('0.7.0'));
    await userEvent
        .setup()
        .click(await screen.findByRole('button', { name: strings.shell.status.update('0.7.0') }));
    expect(platform.updates!.install).toHaveBeenCalled();
});

describe('notifications', () => {
    const shown: Array<{ title: string; options?: NotificationOptions; onclick?: () => void }> = [];
    beforeEach(() => {
        shown.length = 0;
        vi.stubGlobal(
            'Notification',
            Object.assign(
                function (
                    this: (typeof shown)[number],
                    title: string,
                    options?: NotificationOptions,
                ) {
                    this.title = title;
                    this.options = options;
                    shown.push(this);
                    Object.assign(this, { close() {} });
                },
                { permission: 'granted' },
            ),
        );
        vi.spyOn(document, 'hasFocus').mockReturnValue(false);
    });

    it('notifies for direct messages in the background and opens them on click', async () => {
        const { platform, router } = setup({
            'GET /api/channels/d1/messages?limit=50': { messages: [], hasMore: false },
        });
        await ready();
        act(() => sockets.at(-1)!.fire('message:created', message()));
        await waitFor(() => expect(shown).toHaveLength(1));
        expect(shown[0]!.title).toBe('June');
        expect(shown[0]!.options?.body).toBe('hi @Ada');
        act(() => shown[0]!.onclick!());
        expect(platform.focusWindow).toHaveBeenCalled();
        await waitFor(() => expect(router.state.location.pathname).toBe('/dm/d1'));
    });

    it('shows the sender avatar, re-alerts per message and names the server for mentions', async () => {
        setup();
        await ready();
        act(() =>
            sockets
                .at(-1)!
                .fire('message:created', message({ authorImage: '/api/files/june.png' })),
        );
        act(() =>
            sockets
                .at(-1)!
                .fire('message:created', message({ id: '01900000000010', channelId: 'c1' })),
        );
        await waitFor(() => expect(shown).toHaveLength(2));
        expect(shown[0]!.options).toMatchObject({
            icon: expect.stringMatching(/\/api\/files\/june\.png$/),
            renotify: true,
        });
        expect(shown[1]!.title).toBe('June in #general (Garden)');
        expect(shown[1]!.options?.icon).toMatch(/apple-touch-icon\.png$/);
    });

    it('hides message content when asked to', async () => {
        updatePrefs({ notificationContent: false });
        setup();
        await ready();
        act(() => sockets.at(-1)!.fire('message:created', message()));
        await waitFor(() => expect(shown).toHaveLength(1));
        expect(shown[0]!.options?.body).toBe(strings.alerts.hiddenBody);
        updatePrefs({ notificationContent: true });
    });

    it('rings through a notification and stays quiet in do not disturb', async () => {
        setup({ 'GET /api/me': { ...ada, status: 'dnd' } });
        await ready();
        act(() => sockets.at(-1)!.fire('message:created', message()));
        act(() =>
            sockets.at(-1)!.fire('call:ring', { channelId: 'd1', userId: 'u2', name: 'June' }),
        );
        await waitFor(() =>
            expect(shown.map((n) => n.title)).toEqual([
                strings.alerts.calling.replace('{name}', 'June'),
            ]),
        );
    });
});

describe('on a phone', () => {
    beforeEach(() =>
        vi.stubGlobal('matchMedia', (query: string) => ({
            matches: query === '(max-width: 640px)',
            media: query,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
        })),
    );
    afterEach(() => vi.unstubAllGlobals());

    it('keeps the nav in a drawer opened from the status line', async () => {
        const { router } = setup({
            'GET /api/channels/d1/messages?limit=50': { messages: [], hasMore: false },
        });
        const open = await screen.findByRole('button', { name: strings.shell.panel.openNav });
        expect(screen.queryByRole('navigation', { name: strings.nav.label })).toBeNull();

        await userEvent.click(open);
        const nav = await screen.findByRole('navigation', { name: strings.nav.label });
        await userEvent.click(within(nav).getByRole('link', { name: /June/ }));
        await waitFor(() => expect(router.state.location.pathname).toBe('/dm/d1'));
        expect(screen.queryByRole('navigation', { name: strings.nav.label })).toBeNull();
    });
});

it('pops the inspector out into its own window', async () => {
    setup();
    await ready();
    const frame = document.createElement('iframe');
    document.body.append(frame);
    vi.spyOn(window, 'open').mockReturnValue(frame.contentWindow);
    act(() => popOutInspector());
    await waitFor(() =>
        expect(frame.contentDocument!.body.textContent).toContain(strings.voice.inspector.title),
    );
    expect(frame.contentDocument!.title).toBe(strings.voice.inspector.windowTitle);
    act(() => inspectorPopped.set(false));
    frame.remove();
});
