import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryHistory } from '@tanstack/react-router';
import { afterEach, beforeEach, vi } from 'vitest';
import type { Channel, Member, Participant } from '@petal/protocol';
import { strings } from '@petal/strings';
import { Root } from '#app/Root';
import { createAppRouter } from '#app/router';
import { prefs, updatePrefs } from '#app/lib/prefs';
import { createServices } from '#app/lib/services';
import { idleVoice, participants, voice } from '#app/voice/store';
import { MIC_UNAVAILABLE } from '#app/voice/mic';
import { pinnedTile } from './stage';
import { ada, fakeApi, fakeAuth, platform, serverDetail } from '#app/test/fakes';

vi.mock('#app/lib/socket', async () => (await import('#app/test/fakes')).mockSocketModule());
vi.mock('#app/voice/controller', async (orig) => ({
    ...(await orig<typeof import('#app/voice/controller')>()),
    joinVoice: vi.fn(async () => {}),
    toggleDeafen: vi.fn(async () => {}),
    retryMic: vi.fn(async () => {}),
}));
const controller = await import('#app/voice/controller');

const s = strings.voice;
const lounge: Channel = {
    id: 'c2',
    serverId: 's1',
    type: 'voice',
    name: 'Lounge',
    topic: null,
    position: 0,
};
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

beforeEach(() => {
    updatePrefs({ callLayout: 'grid' });
    pinnedTile.set(null);
    vi.stubGlobal('matchMedia', (query: string) => ({
        matches: query.includes('(max-width: 640px)'),
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
    }));
});
afterEach(() => {
    vi.unstubAllGlobals();
    voice.set(idleVoice);
    participants.set({});
});

function setup() {
    const server = { id: 's1', name: 'Garden', icon: null, ownerId: 'o' };
    const api = fakeApi({
        'GET /api/me': ada,
        'GET /api/servers': [server],
        'GET /api/servers/s1': serverDetail(server, [lounge]),
        'GET /api/servers/s1/reads': [],
        'GET /api/servers/s1/members': [member(ada.id, 'Ada'), member('u2', 'June')],
    });
    const services = createServices(platform, { api, auth: fakeAuth() });
    const router = createAppRouter(
        services,
        createMemoryHistory({ initialEntries: ['/servers/s1/c2'] }),
    );
    render(<Root services={services} router={router} />);
    return { router };
}

// The startup snapshot replaces call state, so tests set theirs after it lands.
const settle = () => act(() => new Promise((r) => setTimeout(r, 20)));

const join = () =>
    act(() =>
        voice.set({
            ...idleVoice,
            status: 'connected',
            channelId: 'c2',
            serverId: 's1',
            since: Date.now(),
        }),
    );

it('shows who is in the channel and a join button before joining', async () => {
    const user = userEvent.setup();
    setup();
    await screen.findByRole('button', { name: /Join/ });
    await settle();
    act(() => participants.set({ c2: [inCall('u2')] }));
    const here = (await screen.findByText(s.stage.here)).closest('section')!;
    expect(within(here).getByText('June')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Join/ }));
    expect(controller.joinVoice).toHaveBeenCalled();
});

it('gives the call screen big controls and the rest of the app a compact bar', async () => {
    const user = userEvent.setup();
    const { router } = setup();
    await screen.findByRole('button', { name: /Join/ });
    await settle();
    act(() => participants.set({ c2: [inCall(ada.id), inCall('u2')] }));
    join();
    const bar = await screen.findByRole('region', { name: s.bar.region });
    await user.click(within(bar).getByRole('button', { name: s.bar.deafen }));
    expect(controller.toggleDeafen).toHaveBeenCalled();
    expect(within(bar).getByRole('button', { name: s.bar.camera })).toBeInTheDocument();
    expect(within(bar).queryByRole('button', { name: s.bar.open('Lounge') })).toBeNull();

    await act(() => router.navigate({ to: '/servers/$serverId', params: { serverId: 's1' } }));
    await waitFor(() =>
        expect(within(bar).getByRole('button', { name: s.bar.open('Lounge') })).toBeInTheDocument(),
    );
    expect(within(bar).queryByRole('button', { name: s.bar.deafen })).toBeNull();
    expect(within(bar).getByRole('button', { name: s.bar.mute })).toBeInTheDocument();
});

it('pins a tile on tap and goes back to the grid on a second tap', async () => {
    const user = userEvent.setup();
    setup();
    await screen.findByRole('button', { name: /Join/ });
    await settle();
    act(() => participants.set({ c2: [inCall(ada.id), inCall('u2')] }));
    join();
    await screen.findAllByText('June');
    await user.click(screen.getAllByText('June')[0]!);
    expect(prefs.get().callLayout).toBe('speaker');
    expect(pinnedTile.get()).toBe('cam:u2');
    await user.click(screen.getAllByText('June')[0]!);
    expect(prefs.get().callLayout).toBe('grid');
    expect(pinnedTile.get()).toBeNull();
    expect(screen.queryByRole('radio', { name: new RegExp(s.stage.layouts.grid) })).toBeNull();
});

it('keeps a call problem in view while the bar is compact, with its fix one tap away', async () => {
    const user = userEvent.setup();
    const { router } = setup();
    await screen.findByRole('button', { name: /Join/ });
    await settle();
    join();
    await act(() => router.navigate({ to: '/servers/$serverId', params: { serverId: 's1' } }));
    act(() => voice.set({ ...voice.get(), error: MIC_UNAVAILABLE }));
    const bar = await screen.findByRole('region', { name: s.bar.region });
    const notice = within(bar).getByRole('status');
    expect(notice).toHaveTextContent(MIC_UNAVAILABLE);
    await user.click(within(notice).getByRole('button', { name: s.bar.retryMic }));
    expect(controller.retryMic).toHaveBeenCalled();

    act(() => voice.set({ ...voice.get(), serverMuted: true }));
    expect(within(bar).getByRole('status')).toHaveTextContent(s.moderation.serverMuted);
    await act(() =>
        router.navigate({
            to: '/servers/$serverId/$channelId',
            params: { serverId: 's1', channelId: 'c2' },
        }),
    );
    await waitFor(() =>
        expect(within(bar).getByRole('status')).toHaveTextContent(s.moderation.mutedHint),
    );
});
