import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryHistory } from '@tanstack/react-router';
import { afterEach, beforeEach, vi } from 'vitest';
import type { Channel, ChannelRead, Dm, Member, Participant } from '@petal/protocol';
import { fill, strings } from '@petal/strings';
import { Root } from '#app/Root';
import { createAppRouter } from '#app/router';
import { closeOverlay } from '#app/lib/overlays';
import { updatePrefs } from '#app/lib/prefs';
import { createServices } from '#app/lib/services';
import { flash } from '#app/lib/status';
import { idleVoice, participants, voice } from '#app/voice/store';
import { ada, fakeApi, fakeAuth, platform, serverDetail, type Routes } from '#app/test/fakes';

vi.mock('#app/lib/socket', async () => (await import('#app/test/fakes')).mockSocketModule());
vi.mock('#app/voice/controller', async (orig) => ({
    ...(await orig<typeof import('#app/voice/controller')>()),
    toggleMute: vi.fn(async () => {}),
    leaveVoice: vi.fn(async () => {}),
}));
const speakers = new Map<string, (on: boolean) => void>();
vi.mock('#app/voice/levels', async (orig) => ({
    ...(await orig<typeof import('#app/voice/levels')>()),
    watchSpeaking: (id: string, listener: (on: boolean) => void) => {
        speakers.set(id, listener);
        return () => speakers.delete(id);
    },
}));
const controller = await import('#app/voice/controller');

const p = strings.home.phone;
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
    preview: {
        authorId: ada.id,
        content: 'see you **saturday**',
        createdAt: '2026-01-02T00:00:00.000Z',
    },
};
const server = { id: 's1', name: 'Garden', icon: null, ownerId: 'o' };
const general: Channel = {
    id: 'c1',
    serverId: 's1',
    type: 'text',
    name: 'general',
    topic: null,
    position: 0,
};
const lounge: Channel = {
    id: 'c2',
    serverId: 's1',
    type: 'voice',
    name: 'Lounge',
    topic: null,
    position: 1,
};
const reads: ChannelRead[] = [
    { channelId: 'c1', lastReadId: null, lastMessageId: '01900000000003', mentionCount: 2 },
];
const member = (userId: string, name: string): Member => ({
    userId,
    name,
    username: name.toLowerCase(),
    roleIds: [],
    image: null,
    joinedAt: '2026-01-01T00:00:00.000Z',
});
const inCall = (userId: string): Participant => ({
    userId,
    muted: false,
    deafened: false,
    serverMuted: false,
    serverDeafened: false,
    camera: false,
    screen: false,
});

let phone = true;
const listeners = new Set<() => void>();

beforeEach(() => {
    phone = true;
    updatePrefs({ rootTab: 'servers' });
    vi.stubGlobal('matchMedia', (query: string) => ({
        get matches() {
            return phone && query === '(max-width: 640px)';
        },
        media: query,
        addEventListener: (_: string, l: () => void) => listeners.add(l),
        removeEventListener: (_: string, l: () => void) => listeners.delete(l),
    }));
});
afterEach(() => {
    vi.unstubAllGlobals();
    listeners.clear();
    voice.set(idleVoice);
    participants.set({});
    closeOverlay();
});

const resize = (next: boolean) =>
    act(() => {
        phone = next;
        for (const l of [...listeners]) l();
    });

function setup(routes: Routes = {}, at = '/') {
    const api = fakeApi({
        'GET /api/me': ada,
        'GET /api/servers': [server],
        'GET /api/servers/s1': serverDetail(server, [general, lounge]),
        'GET /api/servers/s1/reads': reads,
        'GET /api/servers/s1/members': [member(ada.id, 'Ada'), member('u2', 'June')],
        'GET /api/dms': [dm],
        'GET /api/channels/c1/messages?limit=50': { messages: [], hasMore: false },
        'GET /api/channels/d1/messages?limit=50': { messages: [], hasMore: false },
        ...routes,
    });
    const services = createServices(platform, { api, auth: fakeAuth() });
    const router = createAppRouter(services, createMemoryHistory({ initialEntries: [at] }));
    render(<Root services={services} router={router} />);
    return { router };
}

const tab = (name: string) => screen.findByRole('tab', { name: new RegExp(`^${name}`) });

it('lists servers and conversations in tabs, with activity on the tabs not shown', async () => {
    const user = userEvent.setup();
    setup();
    const garden = await screen.findByRole('link', { name: /Garden/ });
    expect(within(garden).getByLabelText(strings.nav.activity.mentions(2))).toBeInTheDocument();
    expect(await tab(p.tabs.direct)).toHaveTextContent('1');
    expect(screen.queryByRole('contentinfo')).toBeNull();
    expect(screen.queryByRole('button', { name: /navigation/i })).toBeNull();

    await user.click(await tab(p.tabs.direct));
    const row = await screen.findByRole('link', { name: /June/ });
    expect(row).toHaveTextContent(fill(p.mine, { text: 'see you saturday' }));
    expect(await tab(p.tabs.servers)).toHaveTextContent('2');
});

it('steps into a conversation and back to the direct tab', async () => {
    const user = userEvent.setup();
    const { router } = setup();
    await user.click(await tab(p.tabs.direct));
    await user.click(await screen.findByRole('link', { name: /June/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/dm/d1'));

    await user.click(
        await screen.findByRole('button', { name: strings.shell.back(p.tabs.direct) }),
    );
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(await tab(p.tabs.direct)).toHaveAttribute('aria-selected', 'true');
});

it('goes back to the tab you left from, not the one the page belongs to', async () => {
    const user = userEvent.setup();
    const { router } = setup();
    await user.click(await tab(p.tabs.friends));
    await act(() => router.navigate({ to: '/dm/$channelId', params: { channelId: 'd1' } }));
    await user.click(
        await screen.findByRole('button', { name: strings.shell.back(p.tabs.friends) }),
    );
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(await tab(p.tabs.friends)).toHaveAttribute('aria-selected', 'true');
});

it('steps from a server to a channel and back up a level at a time', async () => {
    const user = userEvent.setup();
    const { router } = setup();
    await user.click(await screen.findByRole('link', { name: /Garden/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/servers/s1'));
    const nav = await screen.findByRole('navigation', { name: strings.nav.label });
    expect(within(nav).getByRole('heading', { name: 'Garden' })).toBeInTheDocument();

    await user.click(within(nav).getByRole('link', { name: /Lounge/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/servers/s1/c2'));
    expect(voice.get().status).toBe('idle');

    await user.click(await screen.findByRole('button', { name: strings.shell.back('Garden') }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/servers/s1'));
    await user.click(
        await screen.findByRole('button', { name: strings.shell.back(p.tabs.servers) }),
    );
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
});

it('offers to create or join when there is nothing yet', async () => {
    const user = userEvent.setup();
    setup({ 'GET /api/servers': [], 'GET /api/dms': [] });
    expect(await screen.findByText(p.noServers)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings.home.joinServer })).toBeInTheDocument();
    await user.click(
        screen.getByRole('button', { name: new RegExp(strings.nav.switcher.addServer) }),
    );
    expect(await screen.findByRole('dialog')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await user.click(await tab(p.tabs.direct));
    expect(await screen.findByText(p.noDms)).toBeInTheDocument();
});

it('shows flash messages as a toast', async () => {
    setup();
    await screen.findByRole('link', { name: /Garden/ });
    act(() => flash('Saved', 'success'));
    expect(await screen.findByText('Saved')).toBeInTheDocument();
});

it('docks the call with mute, leave and who is speaking', async () => {
    const user = userEvent.setup();
    setup();
    await screen.findByRole('link', { name: /Garden/ });
    act(() => {
        participants.set({ c2: [inCall(ada.id), inCall('u2')] });
        voice.set({
            ...idleVoice,
            status: 'connected',
            channelId: 'c2',
            serverId: 's1',
            since: Date.now(),
        });
    });
    const dock = await screen.findByRole('region', { name: strings.voice.bar.region });
    expect(within(dock).getByText('Lounge')).toBeInTheDocument();
    expect(within(dock).getByText('Garden')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Garden/ })).toHaveTextContent(
        fill(p.inVoice, { count: 2, channel: 'Lounge' }),
    );

    await waitFor(() => expect(speakers.has('u2')).toBe(true));
    act(() => speakers.get('u2')!(true));
    expect(within(dock).getByText('June')).toBeInTheDocument();

    await user.click(within(dock).getByRole('button', { name: strings.voice.bar.mute }));
    expect(controller.toggleMute).toHaveBeenCalled();
    await user.click(within(dock).getByRole('button', { name: strings.voice.bar.leave }));
    expect(controller.leaveVoice).toHaveBeenCalled();
});

it('swaps to the desktop shell and back on resize without dropping the call or the draft', async () => {
    const user = userEvent.setup();
    setup({}, '/servers/s1/c1');
    const box = await screen.findByRole('textbox', {
        name: strings.chat.composer.messageLabel('general'),
    });
    await user.type(box, 'half a thought');
    act(() =>
        voice.set({
            ...idleVoice,
            status: 'connected',
            channelId: 'c2',
            serverId: 's1',
            since: Date.now(),
        }),
    );

    resize(false);
    expect(await screen.findByRole('contentinfo')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: strings.nav.label })).toBeInTheDocument();
    expect(
        screen.getByRole('textbox', { name: strings.chat.composer.messageLabel('general') }),
    ).toHaveValue('half a thought');
    expect(voice.get().status).toBe('connected');

    resize(true);
    await waitFor(() => expect(screen.queryByRole('contentinfo')).toBeNull());
    expect(
        await screen.findByRole('button', { name: strings.shell.back('Garden') }),
    ).toBeInTheDocument();
    expect(voice.get().status).toBe('connected');
});

it('opens jump to as a search page with a cancel instead of key hints', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(await screen.findByRole('button', { name: /find a server/i }));
    const page = await screen.findByRole('dialog', { name: strings.shell.palette.title });
    await user.keyboard('lou');
    expect(within(page).getByRole('option', { name: /Lounge/ })).toBeInTheDocument();
    expect(within(page).queryByText(/esc close/i)).toBeNull();
    await user.click(within(page).getByRole('button', { name: strings.common.cancel }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

it('starts a new message on its own page, with picked people as removable chips', async () => {
    const user = userEvent.setup();
    setup({
        'GET /api/contacts': [{ userId: 'u2', name: 'June', username: 'june', image: null }],
    });
    await user.click(await tab(p.tabs.direct));
    await user.click(await screen.findByRole('button', { name: strings.dms.nav.newMessage }));
    const page = await screen.findByRole('dialog', { name: strings.dms.newDm.title });
    await user.click(await within(page).findByRole('checkbox', { name: /June/ }));
    const chip = within(page).getByRole('button', { name: strings.dms.newDm.remove('June') });
    await user.click(chip);
    expect(within(page).getByRole('checkbox', { name: /June/ })).not.toBeChecked();
    expect(within(page).getByRole('button', { name: strings.dms.newDm.message })).toBeDisabled();
});
