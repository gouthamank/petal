import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryHistory } from '@tanstack/react-router';
import { afterEach, vi } from 'vitest';
import type { Dm, Message } from '@petal/protocol';
import { list, strings } from '@petal/strings';
import { Root } from '#app/Root';
import { createAppRouter } from '#app/router';
import { incomingCalls } from '#app/lib/calls';
import { presence } from '#app/lib/presence';
import { status } from '#app/lib/status';
import { createServices } from '#app/lib/services';
import {
    ada,
    fakeApi,
    fakeAuth,
    platform,
    readyFromRoutes,
    sockets,
    type Routes,
} from '#app/test/fakes';
import { hasText } from '#app/test/text';

const s = strings.dms;
const chat = strings.chat;
const newFromJune = strings.alerts.newMessage.replace('{name}', 'June');
const fill = (template: string, values: Record<string, string>) =>
    template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '');
const startLine = (text: string) => (_: string, el: Element | null) =>
    el?.tagName === 'P' && el.textContent === `── ${text} ──`;

vi.mock('#app/lib/socket', async () => (await import('#app/test/fakes')).mockSocketModule());

afterEach(() => {
    presence.set({});
    incomingCalls.set([]);
    status.set(null);
});

const june = { userId: 'u2', name: 'June', username: 'june', image: null };
const bo = { userId: 'u3', name: 'Bo', username: 'bo', image: null };
const me = { userId: ada.id, name: ada.name, username: ada.username, image: null };

const direct: Dm = {
    id: 'd1',
    kind: 'dm',
    name: null,
    participants: [me, june],
    lastMessageId: '01900000000002',
    lastReadId: '01900000000001',
    activeAt: '2026-01-02T00:00:00.000Z',
    preview: { authorId: 'u2', content: 'hey', createdAt: '2026-01-01T00:00:00.000Z' },
};
const group: Dm = {
    id: 'd2',
    kind: 'group',
    name: 'plot',
    participants: [me, june, bo],
    lastMessageId: null,
    lastReadId: null,
    activeAt: '2026-01-03T00:00:00.000Z',
    preview: null,
};

const message = (id: string, content: string, extra: Partial<Message> = {}): Message => ({
    id,
    channelId: 'd1',
    threadId: null,
    thread: null,
    authorId: 'u2',
    authorName: 'June',
    authorImage: null,
    content,
    replyTo: null,
    mentions: [],
    attachments: [],
    reactions: [],
    editedAt: null,
    deletedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...extra,
});

function setup(path: string, routes: Routes = {}) {
    const api = fakeApi({
        'GET /api/me': ada,
        'GET /api/servers': [],
        'GET /api/dms': [direct, group],
        'GET /api/channels/d1/messages?limit=50': {
            messages: [message('01900000000002', 'hey ada')],
            hasMore: false,
        },
        'GET /api/channels/d2/messages?limit=50': { messages: [], hasMore: false },
        ...routes,
    });
    const services = createServices(platform, { api, auth: fakeAuth() });
    const router = createAppRouter(services, createMemoryHistory({ initialEntries: [path] }));
    render(<Root services={services} router={router} />);
    return router;
}

it('lists conversations with presence and unread state', async () => {
    setup('/');
    const nav = await screen.findByRole('navigation', { name: 'Navigation' });
    const row = await within(nav).findByRole('link', { name: /June/ });
    expect(within(row).getByLabelText(s.status.offline)).toBeInTheDocument();
    expect(within(row).getByLabelText(s.nav.unread)).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: /plot/ })).toBeInTheDocument();

    act(() => sockets.at(-1)!.fire('presence', { userId: 'u2', status: 'dnd', text: 'busy' }));
    expect(await within(row).findByLabelText(s.status.dnd)).toBeInTheDocument();
});

it('opens a 1:1 conversation with custom status, chat and dm-only commands', async () => {
    setup('/dm/d1');
    expect(await screen.findByRole('heading', { name: 'June' })).toBeInTheDocument();
    expect(await screen.findByText('hey ada')).toBeInTheDocument();
    expect(
        screen.getByText(startLine(fill(chat.list.start.dm, { name: 'June' }))),
    ).toBeInTheDocument();
    act(() =>
        sockets.at(-1)!.fire('ready', {
            ...readyFromRoutes(),
            presence: [{ userId: 'u2', status: 'online', text: 'gardening' }],
        }),
    );
    expect(await screen.findByText('gardening')).toBeInTheDocument();

    const box = screen.getByRole('textbox', { name: chat.composer.messageLabel('June') });
    expect(box).toHaveAttribute('placeholder', chat.composer.placeholder('@June'));
    const user = userEvent.setup();
    await user.type(box, '/');
    const commands = screen.getByRole('listbox');
    expect(within(commands).getByText('/nudge')).toBeInTheDocument();
    expect(within(commands).queryByText('/topic')).not.toBeInTheDocument();
    expect(within(commands).queryByText('/invite')).not.toBeInTheDocument();
});

it('moves a conversation up and flashes when a message arrives elsewhere', async () => {
    setup('/dm/d2');
    await screen.findByRole('heading', { name: 'plot' });
    expect(
        await screen.findByText(
            startLine(
                fill(chat.list.start.namedGroup, { group: 'plot', names: list(['June', 'Bo']) }),
            ),
        ),
    ).toBeInTheDocument();
    act(() =>
        sockets.at(-1)!.fire(
            'message:created',
            message('01900000000009', 'psst', {
                channelId: 'd1',
                createdAt: '2026-01-04T00:00:00.000Z',
            }),
        ),
    );
    expect(await screen.findByText(hasText(newFromJune))).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Navigation' });
    const links = within(nav)
        .getAllByRole('link')
        .map((l) => l.textContent);
    expect(links.findIndex((t) => t?.includes('June'))).toBeLessThan(
        links.findIndex((t) => t?.includes('plot')),
    );
});

it('shakes once for a live nudge and does not replay it on return', async () => {
    const animate = vi.fn();
    HTMLElement.prototype.animate = animate as never;
    const router = setup('/dm/d1');
    await screen.findByRole('heading', { name: 'June' });
    act(() => sockets.at(-1)!.fire('nudge', { channelId: 'd1', userId: 'u2', name: 'June' }));
    expect(animate).toHaveBeenCalledTimes(1);

    await act(() => router.navigate({ to: '/dm/$channelId', params: { channelId: 'd2' } }));
    await screen.findByRole('heading', { name: 'plot' });
    await act(() => router.navigate({ to: '/dm/$channelId', params: { channelId: 'd1' } }));
    await screen.findByRole('heading', { name: 'June' });
    expect(animate).toHaveBeenCalledTimes(1);
});

it('stays quiet in do not disturb', async () => {
    setup('/dm/d2', { 'GET /api/me': { ...ada, status: 'dnd' } });
    await screen.findByRole('heading', { name: 'plot' });
    act(() =>
        sockets.at(-1)!.fire(
            'message:created',
            message('01900000000009', 'psst', {
                channelId: 'd1',
                createdAt: '2026-01-04T00:00:00.000Z',
            }),
        ),
    );
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText(hasText(newFromJune))).not.toBeInTheDocument();
});

it('rings for incoming calls and declines', async () => {
    setup('/');
    await screen.findByRole('navigation', { name: 'Navigation' });
    const socket = sockets.at(-1)!;
    act(() => socket.fire('call:ring', { channelId: 'd1', userId: 'u2', name: 'June' }));
    const dialog = await screen.findByRole('alertdialog', { name: s.incoming.label('June') });
    await userEvent.setup().click(within(dialog).getByRole('button', { name: s.incoming.decline }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(socket.emitted).toContainEqual(['call:decline', { channelId: 'd1' }]);

    act(() => socket.fire('call:ring', { channelId: 'd1', userId: 'u2', name: 'June' }));
    await screen.findByRole('alertdialog');
    act(() => socket.fire('voice:participants', { channelId: 'd1', participants: [] }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
});

it('sets status from the user menu', async () => {
    setup('/');
    await screen.findByRole('navigation', { name: 'Navigation' });
    const socket = sockets.at(-1)!;
    socket.acks['presence:set'] = (input: { status: string }) => ({
        status: input.status,
        text: null,
    });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: new RegExp(s.statusMenu.trigger) }));
    await user.click(await screen.findByRole('menuitem', { name: new RegExp(s.status.dnd) }));
    expect(socket.emitted).toContainEqual(['presence:set', { status: 'dnd' }]);
    const trigger = screen.getByRole('button', { name: new RegExp(s.statusMenu.trigger) });
    await waitFor(() => expect(within(trigger).getByText(s.status.dnd)).toBeInTheDocument());
});

it('starts a conversation from the new message dialog', async () => {
    const created: Dm = {
        ...direct,
        id: 'd3',
        participants: [me, bo],
        lastMessageId: null,
        lastReadId: null,
    };
    const router = setup('/', {
        'GET /api/contacts': [june, bo],
        'POST /api/dms': created,
        'GET /api/channels/d3/messages?limit=50': { messages: [], hasMore: false },
    });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: s.nav.newMessage }));
    await user.click(await screen.findByRole('checkbox', { name: /Bo/ }));
    await user.click(screen.getByRole('button', { name: s.newDm.message }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/dm/d3'));
    expect(await screen.findByRole('heading', { name: 'Bo' })).toBeInTheDocument();
});
