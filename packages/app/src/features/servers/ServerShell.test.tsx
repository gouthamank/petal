import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryHistory } from '@tanstack/react-router';
import { afterEach, beforeEach, describe, vi } from 'vitest';
import {
    ALL_PERMISSIONS,
    DEFAULT_EVERYONE,
    grant,
    PERM,
    type Channel,
    type Member,
    type Role,
} from '@petal/protocol';
import { fill, strings } from '@petal/strings';
import { Root } from '#app/Root';
import { createAppRouter } from '#app/router';
import { updatePrefs } from '#app/lib/prefs';
import { createServices } from '#app/lib/services';
import {
    ada,
    everyoneRole,
    fakeApi,
    fakeAuth,
    platform,
    readyFromRoutes,
    serverDetail,
    sockets,
    type Routes,
} from '#app/test/fakes';
import { closeOverlay } from '#app/lib/overlays';
import { sidePanel } from '#app/lib/panels';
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

const mods: Role = {
    id: 'mods',
    name: 'Mods',
    color: '#e06c75',
    position: 2,
    permissions: grant(['manageChannels', 'manageRoles', 'kickMembers']),
    everyone: false,
    hoist: true,
};
const helpers: Role = {
    id: 'helpers',
    name: 'Helpers',
    color: '#56b6c2',
    position: 1,
    permissions: 0,
    everyone: false,
    hoist: false,
};
const roles = [everyoneRole, mods, helpers];

const member = (userId: string, name: string, roleIds: string[] = []): Member => ({
    userId,
    name,
    username: name.toLowerCase().replace(/[^a-z0-9]/g, ''),
    roleIds,
    image: null,
    joinedAt: '2026-01-01T00:00:00.000Z',
});

function setup({
    ownerId = 'owner',
    permissions = DEFAULT_EVERYONE,
    channelPermissions,
    roleIds = [],
    routes = {},
}: {
    ownerId?: string;
    permissions?: number;
    channelPermissions?: Record<string, number>;
    roleIds?: string[];
    routes?: Routes;
} = {}) {
    const server = { id: 's1', name: 'Garden', icon: null, ownerId };
    const detail = vi.fn(() =>
        serverDetail(server, [general, lounge], { roles, permissions, channelPermissions }),
    );
    const members = vi.fn(() => [
        member('owner', 'Olive'),
        member('u1', 'Ada', roleIds),
        member('u2', 'Bea', ['helpers']),
        member('u3', 'Cy', ['mods']),
    ]);
    const api = fakeApi({
        'GET /api/me': ada,
        'GET /api/servers': [server],
        'GET /api/servers/s1': detail,
        'GET /api/servers/s1/members': members,
        'GET /api/servers/s1/reads': [],
        'GET /api/channels/c1/messages?limit=50': { messages: [], hasMore: false },
        'GET /api/config': { appUrl: 'https://petal.test' },
        'POST /api/servers/s1/invites': { code: 'aBc12345' },
        ...routes,
    });
    const services = createServices(platform, { api, auth: fakeAuth() });
    const router = createAppRouter(
        services,
        createMemoryHistory({ initialEntries: ['/servers/s1'] }),
    );
    render(<Root services={services} router={router} />);
    return Object.assign(router, { detail, members });
}

const membersPane = () =>
    screen.findByRole('complementary', { name: strings.servers.members.title });
const section = async (pane: HTMLElement, title: string) =>
    (
        await within(pane).findByRole('heading', {
            name: new RegExp(`^(──\\s*)?${title} \\d+$`),
        })
    ).closest('section')!;

it('opens the first text channel with channels and members', async () => {
    const router = setup();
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
    const router = setup();
    await screen.findByRole('heading', { name: 'general' });
    const switcher = screen.getByRole('button', {
        name: new RegExp(`^${'Garden'}, ${strings.nav.switcher.action}`),
    });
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
        await screen.findByRole('button', {
            name: new RegExp(`^${strings.nav.home}, ${strings.nav.switcher.action}`),
        }),
    ).toBeInTheDocument();
});

it('closes the member list from its own header and reopens it from the channel header', async () => {
    setup();
    await screen.findByRole('heading', { name: 'general' });
    const pane = await screen.findByRole('complementary', {
        name: strings.servers.members.title,
    });
    await waitFor(() => expect(pane).toHaveTextContent(`${strings.servers.members.title} 4`));
    const open = new RegExp(strings.servers.channel.members);
    expect(screen.queryByRole('button', { name: open })).not.toBeInTheDocument();
    await userEvent.click(
        within(pane).getByRole('button', {
            name: strings.shell.panel.close(strings.servers.members.title),
        }),
    );
    expect(
        screen.queryByRole('complementary', { name: strings.servers.members.title }),
    ).not.toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: open });
    expect(toggle).toHaveTextContent(`${strings.servers.channel.members}: 4`);
    await userEvent.click(toggle);
    expect(
        screen.getByRole('complementary', { name: strings.servers.members.title }),
    ).toBeInTheDocument();
});

it('invites people from the members pane', async () => {
    setup();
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
    setup();
    await screen.findByRole('heading', { name: 'general' });
    const socket = sockets.at(-1)!;
    act(() => socket.fire('ready', readyFromRoutes()));
    expect(
        screen.queryByRole('status', { name: strings.shell.status.connection }),
    ).not.toBeInTheDocument();
    act(() => socket.fire('disconnect'));
    expect(screen.getByRole('status', { name: strings.shell.status.connection })).toHaveTextContent(
        strings.shell.status.reconnecting,
    );
    act(() => socket.fire('ready', readyFromRoutes()));
    expect(
        screen.queryByRole('status', { name: strings.shell.status.connection }),
    ).not.toBeInTheDocument();
});

it('shows channel management to members who can manage channels', async () => {
    setup({ permissions: DEFAULT_EVERYONE | PERM.manageChannels });
    expect(
        await screen.findByRole('button', { name: strings.nav.server.createOfType.text }),
    ).toBeInTheDocument();
    expect(
        screen.getByRole('button', { name: strings.nav.channel.edit('general') }),
    ).toBeInTheDocument();
});

it('hides channel management and settings without the permissions', async () => {
    setup();
    await screen.findByRole('heading', { name: 'general' });
    expect(
        screen.queryByRole('button', { name: strings.nav.server.createOfType.voice }),
    ).not.toBeInTheDocument();
    expect(
        screen.queryByRole('button', { name: strings.nav.channel.edit('general') }),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: strings.nav.server.menu }));
    expect(
        await screen.findByRole('menuitem', { name: strings.nav.server.leave }),
    ).toBeInTheDocument();
    expect(
        screen.queryByRole('menuitem', { name: strings.nav.server.settings }),
    ).not.toBeInTheDocument();
    expect(
        screen.queryByRole('menuitem', { name: strings.nav.server.createChannel }),
    ).not.toBeInTheDocument();
});

it('shows a disabled composer in a read-only channel', async () => {
    setup({ channelPermissions: { c1: DEFAULT_EVERYONE & ~PERM.sendMessages } });
    const box = await screen.findByRole('textbox', {
        name: strings.chat.composer.messageLabel('general'),
    });
    expect(box).toBeDisabled();
    expect(box).toHaveAttribute('placeholder', strings.servers.access.cannotSend);
    expect(
        screen.queryByRole('button', { name: strings.chat.composer.attach }),
    ).not.toBeInTheDocument();
});

it('groups members by hoisted role with role colours and marks the owner', async () => {
    setup();
    const pane = await membersPane();
    const modsSection = await section(pane, 'Mods');
    expect(within(modsSection).getByText('Cy')).toHaveStyle({ color: '#e06c75' });
    const rest = await section(pane, strings.servers.members.everyone);
    expect(within(rest).getByText('Bea')).toHaveStyle({ color: '#56b6c2' });
    expect(within(rest).getByText('Olive')).toBeInTheDocument();
    expect(within(rest).queryByText('Cy')).not.toBeInTheDocument();
    const owner = within(pane).getByRole('img', { name: strings.servers.members.owner });
    expect(owner.closest('div')).toHaveTextContent('Olive');
    expect(within(pane).getAllByRole('img', { name: strings.servers.members.owner })).toHaveLength(
        1,
    );
});

it('assigns roles from the member menu', async () => {
    const patch = vi.fn(() => member('u2', 'Bea', ['mods', 'helpers']));
    setup({
        ownerId: 'u1',
        permissions: ALL_PERMISSIONS,
        routes: { 'PATCH /api/servers/s1/members/u2': patch },
    });
    const pane = await membersPane();
    const user = userEvent.setup();
    await user.click(
        await within(pane).findByRole('button', {
            name: strings.servers.members.actionsFor('Bea'),
        }),
    );
    await user.click(await screen.findByRole('menuitem', { name: strings.servers.members.roles }));
    const dialog = await screen.findByRole('dialog', { name: /Bea/ });
    expect(within(dialog).getByRole('checkbox', { name: 'Helpers' })).toBeChecked();
    await user.click(within(dialog).getByRole('checkbox', { name: 'Mods' }));
    await user.click(within(dialog).getByRole('button', { name: strings.common.save }));
    await waitFor(() => expect(patch).toHaveBeenCalledWith({ roleIds: ['mods', 'helpers'] }));
    expect(await within(await section(pane, 'Mods')).findByText('Bea')).toBeInTheDocument();
});

it('only offers roles below your own and respects the hierarchy', async () => {
    setup({ roleIds: ['mods'], permissions: DEFAULT_EVERYONE | mods.permissions });
    const pane = await membersPane();
    const user = userEvent.setup();
    expect(await within(await section(pane, 'Mods')).findByText('Ada')).toBeInTheDocument();
    await user.click(
        within(pane).getByRole('button', { name: strings.servers.members.actionsFor('Cy') }),
    );
    expect(
        await screen.findByRole('menuitem', { name: strings.servers.members.sendMessage }),
    ).toBeInTheDocument();
    expect(
        screen.queryByRole('menuitem', { name: strings.servers.members.kick }),
    ).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.click(
        within(pane).getByRole('button', { name: strings.servers.members.actionsFor('Bea') }),
    );
    expect(
        await screen.findByRole('menuitem', { name: strings.servers.members.kick }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: strings.servers.members.roles }));
    const dialog = await screen.findByRole('dialog', { name: /Bea/ });
    expect(within(dialog).getByRole('checkbox', { name: 'Helpers' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('checkbox', { name: 'Mods' })).not.toBeInTheDocument();
});

const unsavedText = strings.ui.unsaved;
const bar = () => screen.queryByRole('region', { name: unsavedText.message });

async function openSettings(tab?: string) {
    await screen.findByRole('heading', { name: 'general' });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: strings.nav.server.menu }));
    await user.click(await screen.findByRole('menuitem', { name: strings.nav.server.settings }));
    if (tab) await user.click(await screen.findByRole('tab', { name: tab }));
    return user;
}

it('creates and edits a role from the Roles tab', async () => {
    let current: Role = {
        id: 'r9',
        name: strings.servers.roles.newRole,
        color: null,
        position: 3,
        permissions: 0,
        everyone: false,
        hoist: false,
    };
    const post = vi.fn(() => current);
    const patch = vi.fn((body?: unknown) => (current = { ...current, ...(body as object) }));
    setup({
        ownerId: 'u1',
        permissions: ALL_PERMISSIONS,
        routes: { 'POST /api/servers/s1/roles': post, 'PATCH /api/servers/s1/roles/r9': patch },
    });
    const user = await openSettings(strings.servers.settings.tabs.roles);
    const r = strings.servers.roles;
    await user.click(await screen.findByRole('button', { name: r.create }));
    expect(post).toHaveBeenCalledWith({ name: r.newRole });

    const name = await screen.findByLabelText(r.name);
    expect(name).toHaveValue(r.newRole);
    await user.click(screen.getByRole('radio', { name: r.colourOption('#98c379') }));
    await waitFor(() => expect(patch).toHaveBeenLastCalledWith({ color: '#98c379' }));
    await user.click(screen.getByRole('checkbox', { name: r.hoist }));
    await waitFor(() => expect(patch).toHaveBeenLastCalledWith({ hoist: true }));
    expect(screen.getByRole('radio', { name: r.colourOption('#98c379') })).toHaveAttribute(
        'aria-checked',
        'true',
    );
    expect(bar()).not.toBeInTheDocument();

    await user.clear(name);
    await user.type(name, 'Gardeners');
    await user.click(screen.getByRole('checkbox', { name: r.perms.manageMessages }));
    await user.click(screen.getByRole('checkbox', { name: r.perms.kickMembers }));
    expect(bar()).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: unsavedText.save }));
    expect(patch).toHaveBeenLastCalledWith({
        name: 'Gardeners',
        permissions: PERM.manageMessages | PERM.kickMembers,
    });
    expect(
        await within(screen.getByRole('list', { name: r.list })).findByText('Gardeners'),
    ).toBeInTheDocument();
    await waitFor(() => expect(bar()).not.toBeInTheDocument());
});

it('shows the unsaved bar for a server rename, with Reset and Save', async () => {
    const patch = vi.fn((body?: unknown) => ({
        id: 's1',
        name: 'Garden',
        icon: null,
        ownerId: 'u1',
        ...(body as object),
    }));
    setup({
        ownerId: 'u1',
        permissions: ALL_PERMISSIONS,
        routes: { 'PATCH /api/servers/s1': patch },
    });
    const user = await openSettings();
    const name = await screen.findByLabelText(strings.servers.settings.name);
    expect(bar()).not.toBeInTheDocument();

    await user.type(name, 's');
    expect(bar()).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: unsavedText.reset }));
    expect(name).toHaveValue('Garden');
    expect(bar()).not.toBeInTheDocument();

    await user.type(name, 's');
    await user.click(screen.getByRole('button', { name: unsavedText.save }));
    expect(patch).toHaveBeenCalledWith({ name: 'Gardens' });
    await waitFor(() => expect(bar()).not.toBeInTheDocument());

    await user.type(name, '!{Enter}');
    expect(patch).toHaveBeenLastCalledWith({ name: 'Gardens!' });
});

it('asks before closing settings with unsaved changes', async () => {
    const patch = vi.fn(() => ({}));
    setup({
        ownerId: 'u1',
        permissions: ALL_PERMISSIONS,
        routes: { 'PATCH /api/servers/s1': patch },
    });
    const user = await openSettings();
    await user.type(await screen.findByLabelText(strings.servers.settings.name), 's');

    await user.click(screen.getByRole('button', { name: strings.ui.dialog.close }));
    const confirm = await screen.findByRole('dialog', { name: unsavedText.confirmTitle });
    await user.click(within(confirm).getByRole('button', { name: unsavedText.keep }));
    expect(screen.getByLabelText(strings.servers.settings.name)).toHaveValue('Gardens');

    await user.click(screen.getByRole('tab', { name: strings.servers.settings.tabs.invites }));
    await user.click(
        within(await screen.findByRole('dialog', { name: unsavedText.confirmTitle })).getByRole(
            'button',
            { name: unsavedText.discard },
        ),
    );
    expect(
        await screen.findByRole('tab', { name: strings.servers.settings.tabs.invites }),
    ).toHaveAttribute('aria-selected', 'true');

    await user.click(screen.getByRole('tab', { name: strings.servers.settings.tabs.general }));
    await user.type(await screen.findByLabelText(strings.servers.settings.name), 's');
    await user.keyboard('{Escape}');
    await user.click(
        within(await screen.findByRole('dialog', { name: unsavedText.confirmTitle })).getByRole(
            'button',
            { name: unsavedText.discard },
        ),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(patch).not.toHaveBeenCalled();
});

it('asks before switching roles with unsaved changes', async () => {
    const patch = vi.fn((body?: unknown) => ({ ...helpers, ...(body as object) }));
    setup({
        ownerId: 'u1',
        permissions: ALL_PERMISSIONS,
        routes: { 'PATCH /api/servers/s1/roles/helpers': patch },
    });
    const user = await openSettings(strings.servers.settings.tabs.roles);
    const r = strings.servers.roles;
    await user.click(await screen.findByRole('button', { name: 'Helpers' }));
    await user.type(screen.getByLabelText(r.name), '!');
    await user.click(screen.getByRole('button', { name: 'Mods' }));
    const confirm = await screen.findByRole('dialog', { name: unsavedText.confirmTitle });
    await user.click(within(confirm).getByRole('button', { name: unsavedText.save }));
    expect(patch).toHaveBeenCalledWith({ name: 'Helpers!' });
    await waitFor(() => expect(screen.getByLabelText(r.name)).toHaveValue('Mods'));
});

it('locks roles at or above your own in the Roles tab', async () => {
    setup({ roleIds: ['mods'], permissions: DEFAULT_EVERYONE | mods.permissions });
    await screen.findByRole('heading', { name: 'general' });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: strings.nav.server.menu }));
    await user.click(await screen.findByRole('menuitem', { name: strings.nav.server.settings }));
    const r = strings.servers.roles;
    expect(
        await screen.findByRole('tab', { name: strings.servers.settings.tabs.roles }),
    ).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByText(r.locked)).toBeInTheDocument();
    expect(screen.getByLabelText(r.name)).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Helpers' }));
    expect(screen.getByLabelText(r.name)).toBeEnabled();
    expect(screen.getByRole('checkbox', { name: r.perms.kickMembers })).toBeEnabled();
    expect(screen.getByRole('checkbox', { name: r.perms.administrator })).toBeDisabled();
});

it('saves channel permission overrides', async () => {
    const put = vi.fn(() => ({}));
    setup({
        ownerId: 'u1',
        permissions: ALL_PERMISSIONS,
        routes: { 'GET /api/channels/c1/overrides': [], 'PUT /api/channels/c1/overrides': put },
    });
    const user = userEvent.setup();
    await user.click(
        await screen.findByRole('button', { name: strings.nav.channel.edit('general') }),
    );
    const p = strings.servers.channelPermissions;
    await user.click(await screen.findByRole('tab', { name: p.tabs.permissions }));
    expect(await screen.findByText(p.none)).toBeInTheDocument();
    expect(
        screen.queryByRole('radiogroup', { name: strings.servers.roles.perms.speak }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('combobox', { name: p.add }));
    await user.click(await screen.findByRole('option', { name: '@everyone' }));
    const send = screen.getByRole('radiogroup', { name: strings.servers.roles.perms.sendMessages });
    expect(within(send).getByRole('radio', { name: new RegExp(p.defaultOn) })).toHaveAttribute(
        'aria-checked',
        'true',
    );
    await user.click(within(send).getByRole('radio', { name: p.deny }));
    const react = screen.getByRole('radiogroup', {
        name: strings.servers.roles.perms.addReactions,
    });
    await user.click(within(react).getByRole('radio', { name: p.allow }));
    await user.click(screen.getByRole('button', { name: unsavedText.save }));
    expect(put).toHaveBeenCalledWith({
        overrides: [
            {
                roleId: 'everyone',
                allow: PERM.addReactions,
                deny: PERM.sendMessages,
            },
        ],
    });
});

it('makes a channel private for a chosen role with one switch', async () => {
    const put = vi.fn(() => ({}));
    setup({
        ownerId: 'u1',
        permissions: ALL_PERMISSIONS,
        routes: { 'GET /api/channels/c1/overrides': [], 'PUT /api/channels/c1/overrides': put },
    });
    const user = userEvent.setup();
    await user.click(
        await screen.findByRole('button', { name: strings.nav.channel.edit('general') }),
    );
    const p = strings.servers.channelPermissions;
    await user.click(await screen.findByRole('tab', { name: p.tabs.permissions }));
    await user.click(await screen.findByRole('checkbox', { name: new RegExp(p.private) }));
    await user.click(screen.getByRole('checkbox', { name: 'Mods' }));
    await user.click(screen.getByRole('button', { name: unsavedText.save }));
    expect(put).toHaveBeenCalledWith({
        overrides: [
            { roleId: 'everyone', allow: 0, deny: PERM.viewChannel },
            { roleId: 'mods', allow: PERM.viewChannel, deny: 0 },
        ],
    });
    await waitFor(() => expect(bar()).not.toBeInTheDocument());
});

it('saves a channel rename from the unsaved bar and on Enter', async () => {
    const patch = vi.fn((body?: unknown) => ({ ...general, ...(body as object) }));
    setup({
        ownerId: 'u1',
        permissions: ALL_PERMISSIONS,
        routes: { 'PATCH /api/channels/c1': patch },
    });
    const user = userEvent.setup();
    await user.click(
        await screen.findByRole('button', { name: strings.nav.channel.edit('general') }),
    );
    const topic = await screen.findByLabelText(strings.servers.editChannel.topic);
    expect(bar()).not.toBeInTheDocument();
    await user.type(topic, '!{Enter}');
    expect(patch).toHaveBeenCalledWith({ name: 'general', topic: 'say hi!' });
    await waitFor(() => expect(bar()).not.toBeInTheDocument());
    expect(screen.getByRole('dialog')).toBeInTheDocument();
});

it('refetches the server detail and members on server:refresh', async () => {
    const router = setup();
    await screen.findByRole('heading', { name: 'general' });
    await waitFor(() => expect(router.members).toHaveBeenCalled());
    const details = router.detail.mock.calls.length;
    const members = router.members.mock.calls.length;
    act(() => sockets.at(-1)!.fire('server:refresh', { serverId: 's1' }));
    await waitFor(() => expect(router.detail.mock.calls.length).toBe(details + 1));
    await waitFor(() => expect(router.members.mock.calls.length).toBe(members + 1));
});

it('applies realtime channel and member events to the cache', async () => {
    setup();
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
        socket.fire('member:upserted', { serverId: 's1', member: member('u1', 'Ada', ['mods']) }),
    );
    const pane = await membersPane();
    expect(await within(await section(pane, 'Mods')).findByText('Ada')).toBeInTheDocument();
});

it('leaves the server view when the user is removed', async () => {
    const router = setup();
    await screen.findByRole('heading', { name: 'general' });
    act(() => sockets.at(-1)!.fire('server:removed', { serverId: 's1', reason: 'kicked' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(
        await screen.findByText(
            hasText(strings.alerts.removed.kicked.replace('{server}', 'Garden')),
        ),
    ).toBeInTheDocument();
});

it('shows renamed members and opens a profile card with the username', async () => {
    const router = setup();
    await screen.findByRole('heading', { name: 'general' });
    act(() =>
        sockets.at(-1)!.fire('member:upserted', {
            serverId: 's1',
            member: { ...member('owner', 'Olive'), name: 'Gardener' },
        }),
    );
    const name = await screen.findByRole('button', { name: 'Gardener' });
    expect(name).toHaveAttribute('title', '@olive');
    await userEvent.click(name);
    const card = await screen.findByRole('dialog', {
        name: fill(strings.profile.label, { name: 'Gardener' }),
    });
    expect(within(card).getByText('@olive')).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: strings.profile.message })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/servers/s1/c1');
});

describe('keyboard', () => {
    afterEach(() => {
        updatePrefs({ vimKeys: false });
        closeOverlay();
    });

    it('jumps to a channel from the ctrl+k palette', async () => {
        const router = setup();
        await screen.findByRole('heading', { name: 'general' });
        const user = userEvent.setup();
        await user.keyboard('{Control>}k{/Control}');
        await user.type(
            await screen.findByRole('textbox', { name: strings.shell.palette.input }),
            'lounge{Enter}',
        );
        await waitFor(() => expect(router.state.location.pathname).toBe('/servers/s1/c2'));
    });

    it('jumps to unread channels with alt+shift+arrows and says when there are none', async () => {
        const router = setup({
            routes: {
                'GET /api/servers/s1/reads': [
                    {
                        channelId: 'c2',
                        lastReadId: '01900000000001',
                        lastMessageId: '01900000000002',
                        mentionCount: 0,
                    },
                ],
            },
        });
        await screen.findByRole('heading', { name: 'general' });
        const user = userEvent.setup();
        await user.keyboard('{Alt>}{Shift>}{ArrowDown}{/Shift}{/Alt}');
        await waitFor(() => expect(router.state.location.pathname).toBe('/servers/s1/c2'));
        await user.keyboard('{Alt>}{Shift>}{ArrowUp}{/Shift}{/Alt}');
        expect(await screen.findByText(strings.shell.keys.noUnread)).toBeInTheDocument();
        expect(router.state.location.pathname).toBe('/servers/s1/c2');
    });

    it('moves between channels with alt+arrows', async () => {
        const router = setup();
        await screen.findByRole('heading', { name: 'general' });
        await userEvent.setup().keyboard('{Alt>}{ArrowDown}{/Alt}');
        await waitFor(() => expect(router.state.location.pathname).toBe('/servers/s1/c2'));
    });

    it('supports j/k and shows the mode when vim keys are on', async () => {
        updatePrefs({ vimKeys: true });
        const router = setup();
        await screen.findByRole('heading', { name: 'general' });
        expect(screen.getByText(strings.shell.status.normal)).toBeInTheDocument();
        await userEvent.setup().keyboard('j');
        await waitFor(() => expect(router.state.location.pathname).toBe('/servers/s1/c2'));
    });

    it('jumps to the last and first channel with G and gg', async () => {
        updatePrefs({ vimKeys: true });
        const router = setup();
        await screen.findByRole('heading', { name: 'general' });
        const user = userEvent.setup();
        await user.keyboard('G');
        await waitFor(() => expect(router.state.location.pathname).not.toBe('/servers/s1/c1'));
        await user.keyboard('gg');
        await waitFor(() => expect(router.state.location.pathname).toBe('/servers/s1/c1'));
    });

    describe('panes', () => {
        // jsdom has no layout, so every connected element counts as on screen.
        beforeEach(() => {
            vi.spyOn(Element.prototype, 'getClientRects').mockImplementation(function (
                this: Element,
            ) {
                return (this.isConnected ? [{}] : []) as unknown as DOMRectList;
            });
        });
        afterEach(() => {
            vi.restoreAllMocks();
            sidePanel.set(true);
        });

        const hello = {
            id: '01900000000001',
            channelId: 'c1',
            threadId: null,
            thread: null,
            authorId: 'olive',
            authorName: 'Olive',
            authorImage: null,
            content: 'hello',
            replyTo: null,
            mentions: [],
            attachments: [],
            reactions: [],
            editedAt: null,
            deletedAt: null,
            createdAt: new Date().toISOString(),
        };
        const withMessage = {
            routes: {
                'GET /api/channels/c1/messages?limit=50': { messages: [hello], hasMore: false },
            },
        };

        const region = (name: string) =>
            document.querySelector<HTMLElement>(`[data-region="${name}"]`)!;

        it('cycles focus through the panes with F6 and Ctrl+brackets', async () => {
            setup();
            await screen.findByRole('heading', { name: 'general' });
            await screen.findByRole('complementary', { name: strings.servers.members.title });
            const user = userEvent.setup();
            await user.keyboard('{F6}');
            expect(region('nav')).toContainElement(document.activeElement as HTMLElement);
            await user.keyboard('{F6}');
            expect(region('messages')).toContainElement(document.activeElement as HTMLElement);
            await user.keyboard('{F6}');
            expect(document.activeElement).toHaveAttribute('data-composer');
            await user.keyboard('{Control>}]{/Control}');
            expect(region('side')).toContainElement(document.activeElement as HTMLElement);
            expect(document.activeElement).toHaveAttribute('data-row');
            await user.keyboard('{Shift>}{F6}{/Shift}');
            expect(document.activeElement).toHaveAttribute('data-composer');
            await user.keyboard('{Control>}[[{/Control}');
            expect(region('messages')).toContainElement(document.activeElement as HTMLElement);
        });

        it('focuses the composer with i, and from a message with Esc', async () => {
            setup(withMessage);
            await screen.findByText('hello');
            await screen.findByRole('heading', { name: 'general' });
            const user = userEvent.setup();
            await user.keyboard('i');
            const box = document.activeElement as HTMLElement;
            expect(box).toHaveAttribute('data-composer');
            expect(box).toHaveValue('');
            await user.keyboard('{Shift>}{F6}{/Shift}');
            expect(document.activeElement).toHaveTextContent('hello');
            await user.keyboard('{Escape}');
            expect(box).toHaveFocus();
            expect(
                screen.getByRole('complementary', { name: strings.servers.members.title }),
            ).toBeInTheDocument();
        });

        it('makes the channel list one tab stop moved through with arrows', async () => {
            setup({ ownerId: 'u1', permissions: ALL_PERMISSIONS });
            await screen.findByRole('heading', { name: 'general' });
            const nav = region('nav');
            const rows = () => [...nav.querySelectorAll<HTMLElement>('[data-row]')];
            await waitFor(() => expect(rows().filter((r) => r.tabIndex === 0)).toHaveLength(1));
            expect(rows().find((r) => r.tabIndex === 0)).toHaveTextContent('general');
            expect(
                within(nav).getByRole('button', { name: strings.nav.channel.edit('general') }),
            ).toHaveAttribute('tabindex', '-1');

            const user = userEvent.setup();
            await user.keyboard('{F6}');
            expect(document.activeElement).toHaveTextContent('general');
            await user.keyboard('{ArrowDown}');
            expect(document.activeElement).toHaveTextContent('Lounge');
            expect(rows().filter((r) => r.tabIndex === 0)).toEqual([document.activeElement]);
            await user.keyboard('{Home}');
            expect(document.activeElement).toHaveTextContent('general');

            await user.keyboard('{Shift>}{F10}{/Shift}');
            const dialog = await screen.findByRole('dialog');
            expect(dialog).toBeInTheDocument();
            await user.keyboard('{Escape}');
            await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
            expect(document.activeElement).toHaveTextContent('general');
        });

        it('moves through members with arrows and opens their menu with Enter', async () => {
            setup({ ownerId: 'u1', permissions: ALL_PERMISSIONS });
            const pane = await screen.findByRole('complementary', {
                name: strings.servers.members.title,
            });
            const rows = () => [...pane.querySelectorAll<HTMLElement>('[data-row]')];
            await waitFor(() => expect(rows().filter((r) => r.tabIndex === 0)).toHaveLength(1));
            const first = rows().find((r) => r.tabIndex === 0)!;
            const user = userEvent.setup();
            first.focus();
            await user.keyboard('{ArrowDown}');
            const second = document.activeElement as HTMLElement;
            expect(second).not.toBe(first);
            expect(rows()).toContain(second);
            await user.keyboard('{Enter}');
            const menu = await screen.findByRole('menu');
            expect(
                within(menu).getByRole('menuitem', { name: strings.servers.members.sendMessage }),
            ).toBeInTheDocument();
            await user.keyboard('{Escape}');
            await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
            await user.keyboard('{ArrowUp}');
            expect(first).toHaveFocus();
        });

        it('hands focus back when the member list closes from inside', async () => {
            setup();
            const pane = await screen.findByRole('complementary', {
                name: strings.servers.members.title,
            });
            const user = userEvent.setup();
            await user.keyboard('{Control>}[[{/Control}');
            expect(pane).toContainElement(document.activeElement as HTMLElement);
            await user.keyboard('{Escape}');
            await waitFor(() =>
                expect(
                    screen.queryByRole('complementary', { name: strings.servers.members.title }),
                ).not.toBeInTheDocument(),
            );
            expect(document.activeElement).toHaveAttribute('data-composer');
        });
    });

    it('lists the bindings in the keys help', async () => {
        setup();
        await screen.findByRole('heading', { name: 'general' });
        await userEvent.setup().keyboard('?');
        const help = await screen.findByRole('dialog', { name: strings.shell.keys.title });
        expect(within(help).getByText('Ctrl+K')).toBeInTheDocument();
        expect(within(help).getByText('Alt+↑↓')).toBeInTheDocument();
        expect(within(help).getByText('Ctrl+Shift+M')).toBeInTheDocument();
        expect(within(help).queryByText('gg / G')).not.toBeInTheDocument();
    });
});

it('closes the member list on Esc', async () => {
    setup();
    await screen.findByRole('complementary', { name: strings.servers.members.title });
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
        expect(
            screen.queryByRole('complementary', { name: strings.servers.members.title }),
        ).not.toBeInTheDocument(),
    );
});
