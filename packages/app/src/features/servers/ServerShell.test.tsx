import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryHistory } from '@tanstack/react-router';
import { afterEach, describe, vi } from 'vitest';
import type { Channel, Member, MemberRole, ServerDetail } from '@petal/protocol';
import { Root } from '#app/Root';
import { createAppRouter } from '#app/router';
import { updatePrefs } from '#app/lib/prefs';
import { createServices } from '#app/lib/services';
import { ada, fakeApi, fakeAuth, platform, sockets } from '#app/test/fakes';

vi.mock('#app/lib/socket', async () => (await import('#app/test/fakes')).mockSocketModule());

const general: Channel = {
    id: 'c1',
    serverId: 's1',
    type: 'text',
    name: 'general',
    topic: 'say hi',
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

const member = (userId: string, name: string, role: MemberRole): Member => ({
    userId,
    name,
    role,
    image: null,
    nickname: null,
    joinedAt: '2026-01-01T00:00:00.000Z',
});

function setup(role: MemberRole) {
    const server = { id: 's1', name: 'Garden', icon: null, ownerId: 'owner' };
    const detail: ServerDetail = { server, role, channels: [general, lounge] };
    const api = fakeApi({
        'GET /api/me': ada,
        'GET /api/servers': [{ ...server, role }],
        'GET /api/servers/s1': detail,
        'GET /api/servers/s1/members': [
            member('owner', 'Olive', 'owner'),
            member('u1', 'Ada', role),
        ],
        'GET /api/servers/s1/reads': [],
        'GET /api/channels/c1/messages?limit=50': { messages: [], hasMore: false },
    });
    const services = createServices(platform, { api, auth: fakeAuth() });
    const router = createAppRouter(
        services,
        createMemoryHistory({ initialEntries: ['/servers/s1'] }),
    );
    render(<Root services={services} router={router} />);
    return router;
}

it('opens the first text channel with channels and members', async () => {
    const router = setup('member');
    expect(await screen.findByRole('heading', { name: 'general' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/servers/s1/c1');
    expect(screen.getByText('say hi')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Lounge/ })).toBeInTheDocument();
    expect(await screen.findByText('Olive')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create text channel' })).not.toBeInTheDocument();
});

it('shows the active server in the switcher and switches from its menu', async () => {
    const router = setup('member');
    await screen.findByRole('heading', { name: 'general' });
    const switcher = screen.getByRole('button', { name: 'Switch server, current: Garden' });
    expect(screen.queryByText(/── Garden/)).not.toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(switcher);
    expect(await screen.findByRole('menuitem', { name: /Garden/ })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /add server/ })).toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: /home/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(
        await screen.findByRole('button', { name: 'Switch server, current: home' }),
    ).toBeInTheDocument();
});

it('toggles the member list from the header and shows the count', async () => {
    setup('member');
    await screen.findByRole('heading', { name: 'general' });
    const toggle = await screen.findByRole('button', { name: 'Toggle member list' });
    await waitFor(() => expect(toggle).toHaveTextContent('members 2'));
    expect(screen.getByRole('complementary', { name: 'Members' })).toBeInTheDocument();
    await userEvent.setup().click(toggle);
    expect(screen.queryByRole('complementary', { name: 'Members' })).not.toBeInTheDocument();
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await userEvent.setup().click(toggle);
    expect(screen.getByRole('complementary', { name: 'Members' })).toBeInTheDocument();
});

it('shows the connection in the status line only while it is down', async () => {
    setup('member');
    await screen.findByRole('heading', { name: 'general' });
    const socket = sockets.at(-1)!;
    act(() => socket.fire('hello', { serverVersion: 'test' }));
    expect(screen.queryByRole('status', { name: 'Connection' })).not.toBeInTheDocument();
    act(() => socket.fire('disconnect'));
    expect(screen.getByRole('status', { name: 'Connection' })).toHaveTextContent('reconnecting');
    act(() => socket.fire('hello', { serverVersion: 'test' }));
    expect(screen.queryByRole('status', { name: 'Connection' })).not.toBeInTheDocument();
});

it('shows channel management to admins', async () => {
    setup('admin');
    expect(await screen.findByRole('button', { name: 'Create text channel' })).toBeInTheDocument();
});

it('applies realtime channel and member events to the cache', async () => {
    setup('member');
    await screen.findByRole('heading', { name: 'general' });
    const socket = sockets.at(-1)!;

    act(() =>
        socket.fire('channel:upserted', {
            ...general,
            id: 'c3',
            name: 'announcements',
            position: 1,
        }),
    );
    expect(await screen.findByRole('link', { name: /announcements/ })).toBeInTheDocument();

    act(() =>
        socket.fire('member:upserted', { serverId: 's1', member: member('u1', 'Ada', 'admin') }),
    );
    expect(await screen.findByRole('button', { name: 'Create text channel' })).toBeInTheDocument();
    const admins = screen.getByText(/admins/).closest('section')!;
    expect(within(admins).getByText('Ada')).toBeInTheDocument();
});

it('leaves the server view when the user is removed', async () => {
    const router = setup('member');
    await screen.findByRole('heading', { name: 'general' });
    act(() => sockets.at(-1)!.fire('server:removed', { serverId: 's1', reason: 'kicked' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(await screen.findByText('you were removed from Garden')).toBeInTheDocument();
});

it('shows nicknames with the real name as a hint', async () => {
    const router = setup('member');
    await screen.findByRole('heading', { name: 'general' });
    act(() =>
        sockets.at(-1)!.fire('member:upserted', {
            serverId: 's1',
            member: { ...member('owner', 'Olive', 'owner'), nickname: 'Gardener' },
        }),
    );
    expect(await screen.findByText('Gardener')).toHaveAttribute('title', 'Olive');
    expect(router.state.location.pathname).toBe('/servers/s1/c1');
});

describe('keyboard', () => {
    afterEach(() => updatePrefs({ vimKeys: false }));

    it('jumps to a channel from the ctrl+k palette', async () => {
        const router = setup('member');
        await screen.findByRole('heading', { name: 'general' });
        const user = userEvent.setup();
        await user.keyboard('{Control>}k{/Control}');
        await user.type(await screen.findByRole('textbox', { name: 'Jump to' }), 'lounge{Enter}');
        await waitFor(() => expect(router.state.location.pathname).toBe('/servers/s1/c2'));
    });

    it('moves between channels with alt+arrows', async () => {
        const router = setup('member');
        await screen.findByRole('heading', { name: 'general' });
        await userEvent.setup().keyboard('{Alt>}{ArrowDown}{/Alt}');
        await waitFor(() => expect(router.state.location.pathname).toBe('/servers/s1/c2'));
    });

    it('supports j/k and shows the mode when vim keys are on', async () => {
        updatePrefs({ vimKeys: true });
        const router = setup('member');
        await screen.findByRole('heading', { name: 'general' });
        expect(screen.getByText('NORMAL')).toBeInTheDocument();
        await userEvent.setup().keyboard('j');
        await waitFor(() => expect(router.state.location.pathname).toBe('/servers/s1/c2'));
    });
});
