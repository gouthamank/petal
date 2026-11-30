import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryHistory } from '@tanstack/react-router';
import { vi } from 'vitest';
import type { Channel, Member } from '@petal/protocol';
import { strings } from '@petal/strings';
import { Root } from '#app/Root';
import { createAppRouter } from '#app/router';
import { createServices } from '#app/lib/services';
import { ada, fakeApi, fakeAuth, platform, sockets } from '#app/test/fakes';
import { idleVoice, participants, patchVoice, voice } from '#app/voice/store';

vi.mock('#app/lib/socket', async () => (await import('#app/test/fakes')).mockSocketModule());
vi.mock('#app/voice/controller', async (orig) => ({
    ...(await orig<typeof import('#app/voice/controller')>()),
    joinVoice: vi.fn(),
    toggleMute: vi.fn(),
    toggleCamera: vi.fn(),
    toggleScreen: vi.fn(),
    leaveVoice: vi.fn(),
}));

const controller = await import('#app/voice/controller');
const s = strings.voice;
const joinLounge = s.stage.join.replace('{channel}', 'Lounge');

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
    position: 0,
};
const member = (userId: string, name: string): Member => ({
    userId,
    name,
    nickname: null,
    role: 'member',
    image: null,
    joinedAt: '2026-01-01T00:00:00.000Z',
});

function setup() {
    const server = { id: 's1', name: 'Garden', icon: null, ownerId: 'olive' };
    const api = fakeApi({
        'GET /api/me': ada,
        'GET /api/servers': [{ ...server, role: 'member' }],
        'GET /api/servers/s1': { server, role: 'member', channels: [general, lounge] },
        'GET /api/servers/s1/members': [member('u1', 'Ada'), member('olive', 'Olive')],
        'GET /api/servers/s1/reads': [],
        'GET /api/channels/c1/messages?limit=50': { messages: [], hasMore: false },
    });
    const services = createServices(platform, { api, auth: fakeAuth() });
    const router = createAppRouter(
        services,
        createMemoryHistory({ initialEntries: ['/servers/s1/c2'] }),
    );
    render(<Root services={services} router={router} />);
    return router;
}

beforeEach(() => {
    voice.set(idleVoice);
    participants.set({});
});

it('offers to join and shows who is already in the channel, live', async () => {
    setup();
    const join = await screen.findByRole('button', { name: joinLounge });
    expect(screen.getByText(s.stage.empty)).toBeInTheDocument();

    act(() =>
        sockets.at(-1)!.fire('voice:participants', {
            channelId: 'c2',
            participants: [
                { userId: 'olive', muted: true, deafened: false, camera: false, screen: false },
            ],
        }),
    );
    expect(await screen.findByText(s.stage.muted)).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Navigation' });
    expect(within(nav).getByText('Olive')).toBeInTheDocument();

    await userEvent.click(join);
    expect(controller.joinVoice).toHaveBeenCalledWith(expect.anything(), 'c2', 's1');
});

it('shows the call bar while connected and wires its controls', async () => {
    setup();
    await screen.findByRole('button', { name: joinLounge });
    act(() => {
        patchVoice({
            status: 'connected',
            channelId: 'c2',
            serverId: 's1',
            since: Date.now() - 65_000,
        });
        participants.set({
            c2: [
                { userId: 'u1', muted: false, deafened: false, camera: false, screen: false },
                { userId: 'u2', muted: false, deafened: false, camera: false, screen: false },
            ],
        });
    });
    const bar = await screen.findByRole('region', { name: s.bar.region });
    expect(within(bar).getByText('Lounge')).toBeInTheDocument();
    expect(within(bar).getByText('1:05')).toBeInTheDocument();
    expect(within(bar).getByText(new RegExp(s.bar.inCall(2)))).toBeInTheDocument();
    const mute = screen.getByRole('button', { name: s.bar.mute });
    expect(mute).toHaveAttribute('aria-keyshortcuts', 'Control+Shift+M');
    await userEvent.click(mute);
    expect(controller.toggleMute).toHaveBeenCalled();
    await userEvent.keyboard('{Control>}{Shift>}E{/Shift}{/Control}');
    expect(controller.toggleCamera).toHaveBeenCalled();
    await userEvent.keyboard('{Control>}{Shift>}S{/Shift}{/Control}');
    expect(controller.toggleScreen).toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: s.bar.leave }));
    expect(controller.leaveVoice).toHaveBeenCalled();
});

it('opens the call channel from the call bar', async () => {
    const router = setup();
    await screen.findByRole('button', { name: joinLounge });
    await act(() =>
        router.navigate({
            to: '/servers/$serverId/$channelId',
            params: { serverId: 's1', channelId: 'c1' },
        }),
    );
    act(() =>
        patchVoice({ status: 'connected', channelId: 'c2', serverId: 's1', since: Date.now() }),
    );
    await userEvent.click(await screen.findByRole('button', { name: s.bar.open('Lounge') }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/servers/s1/c2'));
});

it('joins an empty voice channel straight from the nav, but not a busy one', async () => {
    const router = setup();
    await screen.findByRole('button', { name: joinLounge });
    await act(() =>
        router.navigate({
            to: '/servers/$serverId/$channelId',
            params: { serverId: 's1', channelId: 'c1' },
        }),
    );
    const nav = screen.getByRole('navigation', { name: 'Navigation' });
    await userEvent.click(within(nav).getByRole('link', { name: /Lounge/ }));
    expect(controller.joinVoice).toHaveBeenCalledWith(expect.anything(), 'c2', 's1');

    vi.mocked(controller.joinVoice).mockClear();
    await act(() =>
        router.navigate({
            to: '/servers/$serverId/$channelId',
            params: { serverId: 's1', channelId: 'c1' },
        }),
    );
    act(() =>
        participants.set({
            c2: [{ userId: 'olive', muted: false, deafened: false, camera: false, screen: false }],
        }),
    );
    await userEvent.click(within(nav).getByRole('link', { name: /Lounge/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/servers/s1/c2'));
    expect(controller.joinVoice).not.toHaveBeenCalled();
});
