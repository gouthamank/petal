import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryHistory } from '@tanstack/react-router';
import { afterEach, beforeEach, vi } from 'vitest';
import {
    ALL_PERMISSIONS,
    DEFAULT_EVERYONE,
    type Channel,
    type ChannelRead,
    type Member,
} from '@petal/protocol';
import { strings } from '@petal/strings';
import { Root } from '#app/Root';
import { createAppRouter } from '#app/router';
import { createServices } from '#app/lib/services';
import { participants } from '#app/voice/store';
import { reorderingServer } from './useServerMenu';
import { ada, fakeApi, fakeAuth, platform, serverDetail, sockets } from '#app/test/fakes';

vi.mock('#app/lib/socket', async () => (await import('#app/test/fakes')).mockSocketModule());

const s = strings.nav;
const st = strings.servers.settings;
const cp = strings.servers.channelPermissions;
const general: Channel = {
    id: 'c1',
    serverId: 's1',
    type: 'text',
    name: 'general',
    topic: 'say hi',
    position: 0,
};
const pests: Channel = {
    id: 'c3',
    serverId: 's1',
    type: 'text',
    name: 'pests',
    topic: null,
    position: 1,
};
const lounge: Channel = {
    id: 'c2',
    serverId: 's1',
    type: 'voice',
    name: 'Lounge',
    topic: null,
    position: 2,
};
const reads: ChannelRead[] = [
    { channelId: 'c1', lastReadId: null, lastMessageId: '01900000000003', mentionCount: 1 },
];
const member = (userId: string, name: string): Member => ({
    userId,
    name,
    username: name.toLowerCase(),
    roleIds: [],
    image: null,
    joinedAt: '2026-01-01T00:00:00.000Z',
});

beforeEach(() =>
    vi.stubGlobal('matchMedia', (query: string) => ({
        matches: query.includes('(max-width: 640px)'),
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
    })),
);
afterEach(() => {
    vi.unstubAllGlobals();
    participants.set({});
    reorderingServer.set(null);
});

function setup({ owner = true, at = '/servers/s1' } = {}) {
    const server = { id: 's1', name: 'Garden', icon: null, ownerId: owner ? ada.id : 'o' };
    const api = fakeApi({
        'GET /api/me': ada,
        'GET /api/servers': [server],
        'GET /api/servers/s1': serverDetail(server, [general, pests, lounge], {
            permissions: owner ? ALL_PERMISSIONS : DEFAULT_EVERYONE,
        }),
        'GET /api/servers/s1/reads': reads,
        'GET /api/servers/s1/members': [member(ada.id, 'Ada'), member('u2', 'June')],
        'GET /api/config': { appUrl: 'https://petal.test' },
        'PUT /api/servers/s1/channels/order': {},
        'GET /api/servers/s1/invites': [],
        'GET /api/channels/c1/overrides': [{ roleId: 'everyone', allow: 0, deny: 0 }],
    });
    const services = createServices(platform, { api, auth: fakeAuth() });
    const router = createAppRouter(services, createMemoryHistory({ initialEntries: [at] }));
    render(<Root services={services} router={router} />);
    return { router };
}

const nav = () => screen.findByRole('navigation', { name: s.label });
const sheet = (name: string | RegExp) => screen.findByRole('dialog', { name });

it('shows the invite row, sections and a server sheet for the owner', async () => {
    const user = userEvent.setup();
    setup();
    const list = await nav();
    expect(
        within(list).getByRole('button', { name: new RegExp(s.server.invite) }),
    ).toHaveTextContent(s.server.memberCount(2));
    await user.click(within(list).getByRole('button', { name: s.server.menu }));
    const menu = await sheet(/Garden/);
    for (const label of [
        s.server.invite,
        s.server.members,
        s.server.settings,
        s.server.createChannel,
        s.server.reorder,
        s.server.markAllRead,
        s.server.delete,
    ]) {
        expect(within(menu).getByRole('menuitem', { name: label })).toBeInTheDocument();
    }
});

it('gives a member only what their role allows', async () => {
    const user = userEvent.setup();
    setup({ owner: false });
    const list = await nav();
    expect(within(list).queryByRole('button', { name: s.server.createOfType.text })).toBeNull();
    await user.click(within(list).getByRole('button', { name: s.server.menu }));
    const menu = await sheet(/Garden/);
    expect(within(menu).getByRole('menuitem', { name: s.server.leave })).toBeInTheDocument();
    expect(within(menu).queryByRole('menuitem', { name: s.server.reorder })).toBeNull();
    expect(within(menu).queryByRole('menuitem', { name: s.server.delete })).toBeNull();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.contextMenu(within(list).getByRole('link', { name: /general/ }));
    const channel = await sheet(/general/);
    expect(within(channel).queryByRole('menuitem', { name: s.channel.editChannel })).toBeNull();
    expect(within(channel).getByRole('menuitem', { name: s.channel.copyLink })).toBeInTheDocument();
});

it('marks a channel read and copies its link from a long press', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    setup();
    const list = await nav();
    const row = within(list).getByRole('link', { name: /general/ });

    fireEvent.contextMenu(row);
    const channel = await sheet(/general/);
    expect(within(channel).getByText('say hi')).toBeInTheDocument();
    await user.click(within(channel).getByRole('menuitem', { name: s.channel.markRead }));
    await waitFor(() =>
        expect(sockets.at(-1)!.emitted).toContainEqual([
            'channel:read',
            { channelId: 'c1', messageId: '01900000000003' },
        ]),
    );
    await waitFor(() => expect(within(list).queryByLabelText(s.activity.mentions(1))).toBeNull());

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.contextMenu(row);
    await user.click(
        within(await sheet(/general/)).getByRole('menuitem', { name: s.channel.copyLink }),
    );
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('https://petal.test/servers/s1/c1'));
});

it('opens a voice channel without joining and offers a sheet for people in it', async () => {
    const user = userEvent.setup();
    const { router } = setup();
    const list = await nav();
    act(() =>
        participants.set({
            c2: [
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
        }),
    );
    fireEvent.contextMenu(await within(list).findByText('June'));
    const person = await sheet(/June/);
    expect(
        within(person).getByRole('menuitem', { name: strings.voice.moderation.viewProfile }),
    ).toBeInTheDocument();
    expect(
        within(person).getByRole('menuitem', { name: strings.servers.members.sendMessage }),
    ).toBeInTheDocument();
    expect(
        within(person).getByRole('menuitem', { name: strings.voice.moderation.mute }),
    ).toBeInTheDocument();
    await user.keyboard('{Escape}');

    await user.click(within(list).getByRole('link', { name: /Lounge/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/servers/s1/c2'));
    expect(sockets.at(-1)!.emitted.some(([event]) => event === 'voice:join')).toBe(false);
});

it('reorders channels only by their handles in reorder mode', async () => {
    const user = userEvent.setup();
    setup();
    const list = await nav();
    expect(within(list).queryByRole('button', { name: s.reorder.handle('general') })).toBeNull();

    await user.click(within(list).getByRole('button', { name: s.server.menu }));
    await user.click(
        within(await sheet(/Garden/)).getByRole('menuitem', { name: s.server.reorder }),
    );
    expect(await within(list).findByText(s.reorder.hint)).toBeInTheDocument();
    expect(
        within(list).getByRole('button', { name: s.reorder.handle('general') }),
    ).toBeInTheDocument();
    expect(within(list).queryByRole('button', { name: s.server.invite })).toBeNull();

    await user.click(within(list).getByRole('button', { name: s.reorder.done }));
    expect(within(list).queryByRole('button', { name: s.reorder.handle('general') })).toBeNull();
    expect(within(list).getByRole('heading', { name: 'Garden' })).toBeInTheDocument();
});

it('gives a long-pressed channel the same menu as its header, members included', async () => {
    setup();
    const list = await nav();
    fireEvent.contextMenu(within(list).getByRole('link', { name: /general/ }));
    const channel = await sheet(/general/);
    expect(within(channel).getByRole('menuitem', { name: /Members/ })).toBeInTheDocument();
    expect(within(channel).getByRole('menuitem', { name: s.channel.copyLink })).toBeInTheDocument();
});

it('opens the server menu from a long-press in the root list, dialogs included', async () => {
    const user = userEvent.setup();
    setup({ at: '/' });
    fireEvent.contextMenu(await screen.findByRole('link', { name: /Garden/ }));
    const menu = await sheet(/Garden/);
    expect(within(menu).getByRole('menuitem', { name: s.server.invite })).toBeInTheDocument();
    await user.click(within(menu).getByRole('menuitem', { name: s.server.settings }));
    expect(await screen.findByRole('dialog', { name: s.server.settings })).toBeInTheDocument();
});

it('opens the server in reorder mode when asked from the root list', async () => {
    const user = userEvent.setup();
    const { router } = setup({ at: '/' });
    fireEvent.contextMenu(await screen.findByRole('link', { name: /Garden/ }));
    await user.click(
        within(await sheet(/Garden/)).getByRole('menuitem', { name: s.server.reorder }),
    );
    await waitFor(() => expect(router.state.location.pathname).toBe('/servers/s1'));
    expect(await screen.findByText(s.reorder.hint)).toBeInTheDocument();
});

it('opens server settings as pages: sections, roles, then a role', async () => {
    const user = userEvent.setup();
    setup();
    const list = await nav();
    await user.click(await within(list).findByRole('button', { name: s.server.menu }));
    await user.click(
        within(await sheet(/Garden/)).getByRole('menuitem', { name: s.server.settings }),
    );
    const page = await screen.findByRole('dialog', { name: s.server.settings });
    for (const tab of ['general', 'roles', 'invites'] as const)
        expect(
            within(page).getByRole('button', { name: new RegExp(st.tabs[tab]) }),
        ).toBeInTheDocument();
    expect(within(page).getByRole('button', { name: s.server.delete })).toBeInTheDocument();

    await user.click(within(page).getByRole('button', { name: new RegExp(st.tabs.roles) }));
    await user.click(await within(page).findByRole('button', { name: /@everyone/ }));
    expect(await within(page).findByText(strings.servers.roles.everyoneHint)).toBeInTheDocument();

    await user.click(within(page).getByRole('button', { name: strings.common.back }));
    await user.click(within(page).getByRole('button', { name: strings.common.back }));
    expect(
        await within(page).findByRole('button', { name: new RegExp(st.tabs.invites) }),
    ).toBeInTheDocument();
});

it('sets a channel exception with an allow, default or deny switch', async () => {
    const user = userEvent.setup();
    setup();
    fireEvent.contextMenu(within(await nav()).getByRole('link', { name: /general/ }));
    await user.click(
        within(await sheet(/general/)).getByRole('menuitem', { name: /permissions/i }),
    );
    const page = await screen.findByRole('dialog', {
        name: strings.servers.editChannel.phoneSubtitle,
    });
    const send = await within(page).findByRole('radiogroup', {
        name: strings.servers.roles.perms.sendMessages,
    });
    const deny = within(send).getByRole('radio', { name: cp.deny });
    await user.click(deny);
    expect(deny).toHaveAttribute('aria-checked', 'true');
    expect(
        within(page).getByRole('region', { name: strings.ui.unsaved.message }),
    ).toBeInTheDocument();
});
