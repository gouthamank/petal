import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryHistory } from '@tanstack/react-router';
import { vi } from 'vitest';
import type { Channel, Member, Message } from '@petal/protocol';
import { plural, strings } from '@petal/strings';
import { Root } from '#app/Root';
import { createAppRouter } from '#app/router';
import { createServices } from '#app/lib/services';
import { ada, fakeApi, fakeAuth, platform, sockets, serverDetail } from '#app/test/fakes';

const s = strings.chat;

vi.mock('#app/lib/socket', async () => (await import('#app/test/fakes')).mockSocketModule());

const general: Channel = {
    id: 'c1',
    serverId: 's1',
    type: 'text',
    name: 'general',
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
const msg = (id: string, content: string, extra: Partial<Message> = {}): Message => ({
    id,
    channelId: 'c1',
    threadId: null,
    thread: null,
    authorId: 'olive',
    authorName: 'Olive',
    authorImage: null,
    content,
    replyTo: null,
    mentions: [],
    attachments: [],
    reactions: [],
    editedAt: null,
    deletedAt: null,
    createdAt: new Date().toISOString(),
    ...extra,
});

const root = msg('01900000000001', 'what should we plant?', {
    thread: { replyCount: 1, lastReplyAt: new Date().toISOString(), participantIds: ['u1'] },
});
const reply = msg('01900000000002', 'tomatoes', {
    threadId: root.id,
    authorId: 'u1',
    authorName: 'Ada',
});

function setup() {
    const server = { id: 's1', name: 'Garden', icon: null, ownerId: 'olive' };
    const api = fakeApi({
        'GET /api/me': ada,
        'GET /api/servers': [server],
        'GET /api/servers/s1': serverDetail(server, [general]),
        'GET /api/servers/s1/members': [member('u1', 'Ada'), member('olive', 'Olive')],
        'GET /api/servers/s1/reads': [],
        'GET /api/channels/c1/messages?limit=50': { messages: [root], hasMore: false },
        [`GET /api/messages/${root.id}/thread?limit=50`]: {
            root,
            messages: [reply],
            hasMore: false,
        },
    });
    const services = createServices(platform, { api, auth: fakeAuth() });
    const router = createAppRouter(
        services,
        createMemoryHistory({ initialEntries: ['/servers/s1/c1'] }),
    );
    render(<Root services={services} router={router} />);
    return router;
}

it('opens a thread from the reply summary and replies inside it', async () => {
    const router = setup();
    const log = await screen.findByRole('log', { name: s.list.label('general') });
    await userEvent
        .setup()
        .click(within(log).getByRole('button', { name: new RegExp(plural(1, s.replies)) }));
    await waitFor(() => expect(router.state.location.search).toEqual({ thread: root.id }));

    const panel = await screen.findByRole('complementary', { name: s.thread.label });
    expect(await within(panel).findByText('tomatoes')).toBeInTheDocument();
    expect(within(panel).getByText('what should we plant?')).toBeInTheDocument();

    const user = userEvent.setup();
    await user.type(
        within(panel).getByRole('textbox', { name: s.composer.replyInThread }),
        'basil{Enter}',
    );
    await waitFor(() =>
        expect(sockets.at(-1)!.emitted.find(([e]) => e === 'message:send')?.[1]).toMatchObject({
            channelId: 'c1',
            threadId: root.id,
            content: 'basil',
        }),
    );
    expect(within(log).queryByText('basil')).not.toBeInTheDocument();
});

it('routes live thread replies to the thread and updates the summary', async () => {
    setup();
    const log = await screen.findByRole('log', { name: s.list.label('general') });
    const socket = sockets.at(-1)!;
    act(() =>
        socket.fire('message:created', msg('01900000000005', 'peppers', { threadId: root.id })),
    );
    act(() =>
        socket.fire('message:updated', {
            ...root,
            thread: { ...root.thread!, replyCount: 2, participantIds: ['u1', 'olive'] },
        }),
    );
    expect(
        await within(log).findByRole('button', { name: new RegExp(plural(2, s.replies)) }),
    ).toBeInTheDocument();
    expect(within(log).queryByText('peppers')).not.toBeInTheDocument();
});

it('closes the thread on Esc once the reply box has let go of it', async () => {
    const router = setup();
    const log = await screen.findByRole('log', { name: s.list.label('general') });
    const user = userEvent.setup();
    await user.click(within(log).getByRole('button', { name: new RegExp(plural(1, s.replies)) }));
    const panel = await screen.findByRole('complementary', { name: s.thread.label });
    const box = within(panel).getByRole('textbox', { name: s.composer.replyInThread });
    await user.click(box);
    await user.keyboard('{Escape}');
    expect(box).not.toHaveFocus();
    expect(router.state.location.search).toEqual({ thread: root.id });
    await user.keyboard('{Escape}');
    await waitFor(() => expect(router.state.location.search).toEqual({}));
});

it('opens the thread with T on a focused message and lands in its reply box', async () => {
    const router = setup();
    const log = await screen.findByRole('log', { name: s.list.label('general') });
    const row = (await within(log).findByText('what should we plant?')).closest<HTMLElement>(
        '[data-message-id]',
    )!;
    act(() => row.focus());
    const user = userEvent.setup();
    await user.keyboard('t');
    await waitFor(() => expect(router.state.location.search).toEqual({ thread: root.id }));
    const panel = await screen.findByRole('complementary', { name: s.thread.label });
    await waitFor(() =>
        expect(
            within(panel).getByRole('textbox', { name: s.composer.replyInThread }),
        ).toHaveFocus(),
    );
});
