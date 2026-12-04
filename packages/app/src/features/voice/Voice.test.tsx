import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryHistory } from '@tanstack/react-router';
import { vi } from 'vitest';
import type { Channel, Member } from '@petal/protocol';
import { fill, strings } from '@petal/strings';
import { Root } from '#app/Root';
import { createAppRouter } from '#app/router';
import { createServices } from '#app/lib/services';
import { ada, fakeApi, fakeAuth, platform, sockets, serverDetail } from '#app/test/fakes';
import { idleVoice, participants, patchVoice, voice } from '#app/voice/store';
import { updatePrefs } from '#app/lib/prefs';
import { fullscreenTile, pinnedTile } from './stage';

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
    username: name.toLowerCase().replace(/[^a-z0-9]/g, ''),
    roleIds: [],
    image: null,
    joinedAt: '2026-01-01T00:00:00.000Z',
});

function setup() {
    const server = { id: 's1', name: 'Garden', icon: null, ownerId: 'olive' };
    const api = fakeApi({
        'GET /api/me': ada,
        'GET /api/servers': [server],
        'GET /api/servers/s1': serverDetail(server, [general, lounge]),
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
    pinnedTile.set(null);
    fullscreenTile.set(null);
    updatePrefs({ callLayout: 'grid', callStrip: 'bottom' });
});

it('offers to join and shows who is already in the channel, live', async () => {
    setup();
    const join = await screen.findByRole('button', { name: joinLounge });
    expect(screen.getByText(s.stage.empty)).toBeInTheDocument();

    act(() =>
        sockets.at(-1)!.fire('voice:participants', {
            channelId: 'c2',
            participants: [
                {
                    userId: 'olive',
                    muted: true,
                    deafened: false,
                    serverMuted: false,
                    serverDeafened: false,
                    camera: false,
                    screen: false,
                },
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
                {
                    userId: 'u1',
                    muted: false,
                    deafened: false,
                    serverMuted: false,
                    serverDeafened: false,
                    camera: false,
                    screen: false,
                },
                {
                    userId: 'u2',
                    muted: false,
                    deafened: false,
                    serverMuted: false,
                    serverDeafened: false,
                    camera: false,
                    screen: false,
                },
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

    // jsdom has no layout, so every connected element counts as on screen for the pane cycle.
    const rects = vi.spyOn(Element.prototype, 'getClientRects').mockImplementation(function (
        this: Element,
    ) {
        return (this.isConnected ? [{}] : []) as unknown as DOMRectList;
    });
    (document.activeElement as HTMLElement).blur();
    await userEvent.keyboard('{Shift>}{F6}{/Shift}');
    expect(mute).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('button', { name: s.bar.deafen })).toHaveFocus();
    await userEvent.keyboard('{End}');
    expect(screen.getByRole('button', { name: s.bar.leave })).toHaveFocus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(screen.getByRole('button', { name: s.bar.leave })).not.toHaveFocus();
    expect(
        within(bar)
            .getAllByRole('button')
            .filter((b) => b.tabIndex === 0),
    ).toHaveLength(1);
    screen.getByRole('button', { name: s.bar.leave }).focus();
    await userEvent.keyboard('{Enter}');
    expect(controller.leaveVoice).toHaveBeenCalled();
    expect(bar).not.toContainElement(document.activeElement as HTMLElement);
    expect(document.activeElement).not.toBe(document.body);
    rects.mockRestore();
});

it('switches layouts, pins a tile and opens a fullscreen view with its own controls', async () => {
    setup();
    await screen.findByRole('button', { name: joinLounge });
    act(() => {
        patchVoice({ status: 'connected', channelId: 'c2', serverId: 's1', since: Date.now() });
        participants.set({
            c2: [
                {
                    userId: 'u1',
                    muted: false,
                    deafened: false,
                    serverMuted: false,
                    serverDeafened: false,
                    camera: false,
                    screen: false,
                },
                {
                    userId: 'olive',
                    muted: false,
                    deafened: false,
                    serverMuted: false,
                    serverDeafened: false,
                    camera: false,
                    screen: false,
                },
            ],
        });
    });
    const user = userEvent.setup();
    const layouts = await screen.findByRole('radiogroup', { name: s.stage.view });
    expect(screen.queryByLabelText(s.stage.participants)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: fill(s.stage.pin, { name: 'Olive' }) }));
    expect(
        within(layouts).getByRole('radio', { name: new RegExp(s.stage.layouts.speaker) }),
    ).toHaveAttribute('aria-checked', 'true');
    expect(
        screen.getByRole('button', { name: fill(s.stage.unpin, { name: 'Olive' }) }),
    ).toHaveAttribute('aria-pressed', 'true');
    const strip = screen.getByLabelText(s.stage.participants);
    expect(within(strip).getByText('Ada')).toBeInTheDocument();
    expect(within(strip).queryByText('Olive')).not.toBeInTheDocument();

    await user.keyboard('f');
    const full = await screen.findByRole('dialog', { name: s.stage.fullscreenLabel });
    await user.click(within(full).getByRole('button', { name: s.bar.mute }));
    expect(controller.toggleMute).toHaveBeenCalled();
    await user.click(within(full).getByRole('button', { name: s.stage.hideStrip }));
    expect(within(full).queryByLabelText(s.stage.participants)).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(full).not.toBeInTheDocument());
});

it('moves between tiles with arrows, pins with P and comes back from fullscreen with Esc', async () => {
    // jsdom has no layout, so every connected element counts as on screen for the tile list.
    const rects = vi.spyOn(Element.prototype, 'getClientRects').mockImplementation(function (
        this: Element,
    ) {
        return (this.isConnected ? [{}] : []) as unknown as DOMRectList;
    });
    setup();
    await screen.findByRole('button', { name: joinLounge });
    const person = (userId: string) => ({
        userId,
        muted: false,
        deafened: false,
        serverMuted: false,
        serverDeafened: false,
        camera: false,
        screen: false,
    });
    act(() => {
        patchVoice({ status: 'connected', channelId: 'c2', serverId: 's1', since: Date.now() });
        participants.set({ c2: [person('u1'), person('olive')] });
    });
    await screen.findByRole('radiogroup', { name: s.stage.view });
    const tiles = () => [...document.querySelectorAll<HTMLElement>('[data-tile]')];
    await waitFor(() => expect(tiles()).toHaveLength(2));
    expect(tiles().filter((t) => t.tabIndex === 0)).toHaveLength(1);
    expect(
        screen.getByRole('button', { name: fill(s.stage.pin, { name: 'Olive' }) }),
    ).toHaveAttribute('tabindex', '-1');

    const user = userEvent.setup();
    act(() => tiles()[0]!.focus());
    await user.keyboard('{ArrowRight}');
    const olive = document.activeElement as HTMLElement;
    expect(olive).toHaveAccessibleName('Olive');
    await user.keyboard('p');
    expect(
        screen.getByRole('button', { name: fill(s.stage.unpin, { name: 'Olive' }) }),
    ).toHaveAttribute('aria-pressed', 'true');

    const tile = tiles().find((t) => t.getAttribute('aria-label') === 'Olive')!;
    act(() => tile.focus());
    await user.keyboard('{Enter}');
    const full = await screen.findByRole('dialog', { name: s.stage.fullscreenLabel });
    await user.keyboard('{Escape}');
    await waitFor(() => expect(full).not.toBeInTheDocument());
    await waitFor(() =>
        expect(tiles().find((t) => t.getAttribute('aria-label') === 'Olive')).toHaveFocus(),
    );
    rects.mockRestore();
});

it('covers your own screen share with a notice instead of a mirrored preview', async () => {
    setup();
    await screen.findByRole('button', { name: joinLounge });
    act(() => {
        patchVoice({
            status: 'connected',
            channelId: 'c2',
            serverId: 's1',
            since: Date.now(),
            local: { ...idleVoice.local, screen: {} as MediaStreamTrack },
        });
        participants.set({
            c2: [
                {
                    userId: 'u1',
                    muted: false,
                    deafened: false,
                    serverMuted: false,
                    serverDeafened: false,
                    camera: false,
                    screen: true,
                },
            ],
        });
    });
    expect(await screen.findByText(s.tile.ownShare)).toBeInTheDocument();
    expect(document.querySelector('video')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: s.tile.stopSharing }));
    expect(controller.toggleScreen).toHaveBeenCalled();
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
            c2: [
                {
                    userId: 'olive',
                    muted: false,
                    deafened: false,
                    serverMuted: false,
                    serverDeafened: false,
                    camera: false,
                    screen: false,
                },
            ],
        }),
    );
    await userEvent.click(within(nav).getByRole('link', { name: /Lounge/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/servers/s1/c2'));
    expect(controller.joinVoice).not.toHaveBeenCalled();
});
