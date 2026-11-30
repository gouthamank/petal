import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryHistory } from '@tanstack/react-router';
import { afterEach, describe, vi } from 'vitest';
import type { Channel, Member, MemberRole, ServerDetail } from '@petal/protocol';
import { fill, strings } from '@petal/strings';
import { Root } from '#app/Root';
import { createAppRouter } from '#app/router';
import { updatePrefs } from '#app/lib/prefs';
import { createServices } from '#app/lib/services';
import { ada, fakeApi, fakeAuth, platform, sockets } from '#app/test/fakes';
import { hasText } from '#app/test/text';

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
    username: name.toLowerCase().replace(/[^a-z0-9]/g, ''),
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
        'GET /api/config': { appUrl: 'https://petal.test' },
        'POST /api/servers/s1/invites': { code: 'aBc12345' },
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
    expect(
        screen.queryByRole('button', { name: strings.nav.server.createOfType.text }),
    ).not.toBeInTheDocument();
});

it('shows the active server in the switcher and switches from its menu', async () => {
    const router = setup('member');
    await screen.findByRole('heading', { name: 'general' });
    const switcher = screen.getByRole('button', { name: strings.nav.switcher.label('Garden') });
    expect(screen.queryByText(/── Garden/)).not.toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(switcher);
    expect(await screen.findByRole('menuitem', { name: /Garden/ })).toBeInTheDocument();
    expect(
        screen.getByRole('menuitem', { name: strings.nav.switcher.addServer }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: strings.nav.home }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(
        await screen.findByRole('button', { name: strings.nav.switcher.label(strings.nav.home) }),
    ).toBeInTheDocument();
});

it('toggles the member list from the header and shows the count', async () => {
    setup('member');
    await screen.findByRole('heading', { name: 'general' });
    const toggle = await screen.findByRole('button', {
        name: strings.servers.channel.toggleMembers,
    });
    await waitFor(() => expect(toggle).toHaveTextContent(`${strings.servers.channel.members} 2`));
    expect(
        screen.getByRole('complementary', { name: strings.servers.members.title }),
    ).toBeInTheDocument();
    await userEvent.setup().click(toggle);
    expect(
        screen.queryByRole('complementary', { name: strings.servers.members.title }),
    ).not.toBeInTheDocument();
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await userEvent.setup().click(toggle);
    expect(
        screen.getByRole('complementary', { name: strings.servers.members.title }),
    ).toBeInTheDocument();
});

it('invites people from the members pane', async () => {
    setup('member');
    const members = await screen.findByRole('complementary', {
        name: strings.servers.members.title,
    });
    await userEvent.click(
        within(members).getByRole('button', { name: strings.servers.members.invite }),
    );
    const dialog = await screen.findByRole('dialog', { name: strings.servers.invite.title });
    expect(await within(dialog).findByDisplayValue(/aBc12345/)).toBeInTheDocument();
});

it('shows the connection in the status line only while it is down', async () => {
    setup('member');
    await screen.findByRole('heading', { name: 'general' });
    const socket = sockets.at(-1)!;
    act(() => socket.fire('hello', { serverVersion: 'test' }));
    expect(
        screen.queryByRole('status', { name: strings.shell.status.connection }),
    ).not.toBeInTheDocument();
    act(() => socket.fire('disconnect'));
    expect(screen.getByRole('status', { name: strings.shell.status.connection })).toHaveTextContent(
        strings.shell.status.reconnecting,
    );
    act(() => socket.fire('hello', { serverVersion: 'test' }));
    expect(
        screen.queryByRole('status', { name: strings.shell.status.connection }),
    ).not.toBeInTheDocument();
});

it('shows channel management to admins', async () => {
    setup('admin');
    expect(
        await screen.findByRole('button', { name: strings.nav.server.createOfType.text }),
    ).toBeInTheDocument();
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
    expect(
        await screen.findByRole('button', { name: strings.nav.server.createOfType.text }),
    ).toBeInTheDocument();
    const admins = screen
        .getByText(new RegExp(strings.servers.members.groups.admin))
        .closest('section')!;
    expect(within(admins).getByText('Ada')).toBeInTheDocument();
});

it('leaves the server view when the user is removed', async () => {
    const router = setup('member');
    await screen.findByRole('heading', { name: 'general' });
    act(() => sockets.at(-1)!.fire('server:removed', { serverId: 's1', reason: 'kicked' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(
        await screen.findByText(
            hasText(strings.alerts.removed.kicked.replace('{server}', 'Garden')),
        ),
    ).toBeInTheDocument();
});

it('shows nicknames and opens a profile card with the username and real name', async () => {
    const router = setup('member');
    await screen.findByRole('heading', { name: 'general' });
    act(() =>
        sockets.at(-1)!.fire('member:upserted', {
            serverId: 's1',
            member: { ...member('owner', 'Olive', 'owner'), nickname: 'Gardener' },
        }),
    );
    const name = await screen.findByRole('button', { name: 'Gardener' });
    expect(name).toHaveAttribute('title', '@olive');
    await userEvent.click(name);
    const card = await screen.findByRole('dialog', {
        name: fill(strings.profile.label, { name: 'Gardener' }),
    });
    expect(within(card).getByText('@olive')).toBeInTheDocument();
    expect(within(card).getByText('Olive')).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: strings.profile.message })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/servers/s1/c1');
});

describe('keyboard', () => {
    afterEach(() => updatePrefs({ vimKeys: false }));

    it('jumps to a channel from the ctrl+k palette', async () => {
        const router = setup('member');
        await screen.findByRole('heading', { name: 'general' });
        const user = userEvent.setup();
        await user.keyboard('{Control>}k{/Control}');
        await user.type(
            await screen.findByRole('textbox', { name: strings.shell.palette.input }),
            'lounge{Enter}',
        );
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
        expect(screen.getByText(strings.shell.status.normal)).toBeInTheDocument();
        await userEvent.setup().keyboard('j');
        await waitFor(() => expect(router.state.location.pathname).toBe('/servers/s1/c2'));
    });
});
