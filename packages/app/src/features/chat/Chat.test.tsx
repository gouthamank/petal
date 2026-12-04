import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryHistory } from '@tanstack/react-router';
import { afterEach, describe, vi } from 'vitest';
import type { Channel, ChannelRead, Member, Message } from '@petal/protocol';
import { fill, strings } from '@petal/strings';
import { Root } from '#app/Root';
import { createAppRouter } from '#app/router';
import { updatePrefs } from '#app/lib/prefs';
import { createServices } from '#app/lib/services';
import {
    ada,
    apiCalls,
    fakeApi,
    fakeAuth,
    platform,
    readyFromRoutes,
    sockets,
    serverDetail,
    type Routes,
} from '#app/test/fakes';
import { hasText } from '#app/test/text';

const s = strings.chat;
const typingText = s.typing.one.replace('{name}', 'Olive Hart');

vi.mock('#app/lib/socket', async () => (await import('#app/test/fakes')).mockSocketModule());

const general: Channel = {
    id: 'c1',
    serverId: 's1',
    type: 'text',
    name: 'general',
    topic: null,
    position: 0,
};
const random: Channel = {
    id: 'c2',
    serverId: 's1',
    type: 'text',
    name: 'random',
    topic: null,
    position: 1,
};

const member = (userId: string, name: string): Member => ({
    userId,
    name,
    username: name.toLowerCase().replace(/[^a-z0-9]/g, ''),
    roleIds: [],
    image: null,
    joinedAt: '2026-01-01T00:00:00.000Z',
});

let seq = 0;
const message = (
    authorId: string,
    authorName: string,
    content: string,
    at: string,
    extra: Partial<Message> = {},
): Message => ({
    id: `0190000${String(seq++).padStart(5, '0')}`,
    channelId: 'c1',
    threadId: null,
    thread: null,
    authorId,
    authorName,
    authorImage: null,
    content,
    replyTo: null,
    mentions: [],
    attachments: [],
    reactions: [],
    editedAt: null,
    deletedAt: null,
    createdAt: at,
    ...extra,
});

function setup(history: Message[], reads: ChannelRead[] = [], extra: Routes = {}) {
    const server = { id: 's1', name: 'Garden', icon: null, ownerId: 'olive' };
    const api = fakeApi({
        'GET /api/me': ada,
        'GET /api/servers': [server],
        'GET /api/servers/s1': serverDetail(server, [general, random]),
        'GET /api/servers/s1/members': [member('u1', 'Ada'), member('olive', 'Olive Hart')],
        'GET /api/servers/s1/reads': reads,
        'GET /api/channels/c1/messages?limit=50': { messages: history, hasMore: false },
        ...extra,
    });
    const services = createServices(platform, { api, auth: fakeAuth() });
    const router = createAppRouter(
        services,
        createMemoryHistory({ initialEntries: ['/servers/s1/c1'] }),
    );
    render(<Root services={services} router={router} />);
    return { router, socket: () => sockets.at(-1)! };
}

const image = (id: string, name: string) => ({
    id,
    name,
    size: 2048,
    mime: 'image/png',
    url: `/api/files/${name}`,
});

const log = () => screen.getByRole('log', { name: s.list.label('general') });

describe('message layouts', () => {
    afterEach(() => updatePrefs({ messageLayout: 'tree' }));

    it.each([
        ['tree', 2],
        ['grouped', 2],
        ['boxed', 2],
        ['inline', 3],
    ] as const)(
        'renders %s with display names, runs split by the new divider',
        async (layout, names) => {
            updatePrefs({ messageLayout: layout });
            const first = message('olive', 'Olive Hart', 'morning', '2026-11-28T09:00:00Z');
            setup(
                [
                    first,
                    message('olive', 'Olive Hart', 'tea is ready', '2026-11-28T09:01:00Z'),
                    message('olive', 'Olive Hart', 'anyone?', '2026-11-28T09:02:00Z'),
                ],
                [{ channelId: 'c1', lastReadId: first.id, lastMessageId: null, mentionCount: 0 }],
            );
            expect(
                await within(await screen.findByRole('log')).findByText('morning'),
            ).toBeInTheDocument();
            expect(within(log()).getAllByText('Olive Hart')).toHaveLength(names);
            expect(within(log()).getByText(s.list.new)).toBeInTheDocument();
        },
    );
});

it('sends a message optimistically and replaces it with the server copy', async () => {
    const { socket } = setup([]);
    await screen.findByRole('log');
    let resolve!: (m: Message) => void;
    socket().acks['message:send'] = () => new Promise<Message>((r) => (resolve = r));
    await userEvent.type(
        screen.getByRole('textbox', { name: s.composer.messageLabel('general') }),
        'hello **world**{Enter}',
    );
    const pending = await within(log()).findByText('world');
    expect(pending.tagName).toBe('STRONG');
    expect(socket().emitted.find(([e]) => e === 'message:send')?.[1]).toMatchObject({
        channelId: 'c1',
        content: 'hello **world**',
    });
    await act(async () =>
        resolve(message('u1', 'Ada', 'hello **world**', new Date().toISOString())),
    );
    expect(await within(log()).findByText('world')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: s.composer.messageLabel('general') })).toHaveValue(
        '',
    );
});

it('queues a message typed offline and sends it once on reconnect', async () => {
    const { socket } = setup([]);
    await screen.findByRole('log');
    socket().acks['message:send'] = (input: { content: string }) =>
        message('u1', 'Ada', input.content, new Date().toISOString());
    act(() => {
        socket().connected = false;
        socket().fire('disconnect');
    });
    expect(screen.getByText(strings.shell.offline.composer)).toBeInTheDocument();
    await userEvent.type(
        screen.getByRole('textbox', { name: s.composer.messageLabel('general') }),
        'later{Enter}',
    );
    expect(await within(log()).findByText('later')).toBeInTheDocument();
    expect(socket().emitted.filter(([e]) => e === 'message:send')).toHaveLength(0);

    act(() => {
        socket().connected = true;
        socket().fire('connect');
    });
    await waitFor(() =>
        expect(socket().emitted.filter(([e]) => e === 'message:send')).toHaveLength(1),
    );
    const sent = socket().emitted.find(([e]) => e === 'message:send')![1] as { nonce: string };
    expect(sent.nonce).toMatch(/^[0-9a-f]{32}$/);
});

it('holds an upload added offline and starts it once the connection is back', async () => {
    const { socket } = setup([], [], {
        'POST /api/channels/c1/attachments': image('a9', 'later.png'),
    });
    await screen.findByRole('log');
    act(() => {
        socket().connected = false;
        socket().fire('disconnect');
    });
    await userEvent.upload(
        document.querySelector<HTMLInputElement>('input[type=file]')!,
        new File(['x'], 'later.png', { type: 'image/png' }),
    );
    expect(await screen.findByText(s.composer.waiting)).toBeInTheDocument();
    expect(apiCalls).not.toContain('POST /api/channels/c1/attachments');
    act(() => {
        socket().connected = true;
        socket().fire('connect');
        socket().fire('ready', readyFromRoutes());
    });
    await waitFor(() => expect(apiCalls).toContain('POST /api/channels/c1/attachments'));
    await waitFor(() => expect(screen.queryByText(s.composer.waiting)).toBeNull());
});

it('drops a failed copy once the server copy with its nonce arrives', async () => {
    const { socket } = setup([]);
    await screen.findByRole('log');
    socket().acks['message:send'] = () => {
        throw new Error('operation has timed out');
    };
    await userEvent.type(
        screen.getByRole('textbox', { name: s.composer.messageLabel('general') }),
        'slow{Enter}',
    );
    expect(await screen.findByText(s.message.failed.timeout, { exact: false })).toBeInTheDocument();
    const { nonce } = socket().emitted.find(([e]) => e === 'message:send')![1] as {
        nonce: string;
    };
    act(() =>
        socket().fire('message:created', {
            ...message('u1', 'Ada', 'slow', new Date().toISOString()),
            nonce,
        }),
    );
    await waitFor(() =>
        expect(screen.queryByText(s.message.failed.timeout, { exact: false })).toBeNull(),
    );
    expect(within(log()).getAllByText('slow')).toHaveLength(1);
});

it('keeps an unsent draft per channel across a channel switch and clears it on send', async () => {
    const { router, socket } = setup([]);
    await screen.findByRole('log');
    const box = () => screen.getByRole('textbox', { name: s.composer.messageLabel('general') });
    await userEvent.type(box(), 'half a thought');
    await router.navigate({
        to: '/servers/$serverId/$channelId',
        params: { serverId: 's1', channelId: 'c2' },
    });
    expect(
        await screen.findByRole('textbox', { name: s.composer.messageLabel('random') }),
    ).toHaveValue('');
    await router.navigate({
        to: '/servers/$serverId/$channelId',
        params: { serverId: 's1', channelId: 'c1' },
    });
    expect(
        await screen.findByRole('textbox', { name: s.composer.messageLabel('general') }),
    ).toHaveValue('half a thought');

    socket().acks['message:send'] = (input: { content: string }) =>
        message('u1', 'Ada', input.content, new Date().toISOString());
    await userEvent.type(box(), '{Enter}');
    await waitFor(() => expect(box()).toHaveValue(''));
    expect(sessionStorage.getItem('petal.draft.c1')).toBeNull();
});

it('offers slash commands and renders /me as an action', async () => {
    const { socket } = setup([]);
    await screen.findByRole('log');
    socket().acks['message:send'] = (input: { content: string }) =>
        message('u1', 'Ada', input.content, new Date().toISOString());
    const box = screen.getByRole('textbox', { name: s.composer.messageLabel('general') });
    await userEvent.type(box, '/');
    expect(screen.getByRole('listbox', { name: s.composer.commands })).toHaveTextContent(
        s.commands.me.usage,
    );
    await userEvent.type(box, 'm{Tab}waves hello{Enter}');
    expect(await within(log()).findByText(/waves hello/)).toBeInTheDocument();
    expect(within(log()).getByText('*', { exact: false })).toBeInTheDocument();
});

it('formats the selection with shortcuts and opens the formatting guide', async () => {
    setup([]);
    await screen.findByRole('log');
    const user = userEvent.setup();
    const box = screen.getByRole<HTMLTextAreaElement>('textbox', {
        name: s.composer.messageLabel('general'),
    });
    await user.type(box, 'make this loud');
    box.setSelectionRange(5, 9);
    await user.keyboard('{Control>}b{/Control}');
    expect(box).toHaveValue('make **this** loud');
    expect([box.selectionStart, box.selectionEnd]).toEqual([7, 11]);
    await user.keyboard('{Control>}b{/Control}');
    expect(box).toHaveValue('make this loud');

    await user.click(screen.getByRole('button', { name: /help/ }));
    await user.click(await screen.findByRole('button', { name: s.formatting.keysMore }));
    const guide = await screen.findByRole('dialog', { name: s.formatting.title });
    expect(within(guide).getByText(strings.common.keys.bold)).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(guide).not.toBeInTheDocument());
});

it('keeps the left arm of /shrug through markdown', async () => {
    const { socket } = setup([]);
    await screen.findByRole('log');
    socket().acks['message:send'] = (input: { content: string }) =>
        message('u1', 'Ada', input.content, new Date().toISOString());
    const box = screen.getByRole('textbox', { name: s.composer.messageLabel('general') });
    await userEvent.type(box, '/shrug fine{Enter}');
    expect(await within(log()).findByText('fine ¯\\_(ツ)_/¯')).toBeInTheDocument();
});

it('shows live messages, typing and unread markers for other channels', async () => {
    const { socket } = setup([]);
    await screen.findByRole('log');
    act(() => socket().fire('ready', readyFromRoutes()));
    act(() => socket().fire('typing', { channelId: 'c1', userId: 'olive', name: 'Olive Hart' }));
    expect(await screen.findByText(hasText(typingText))).toBeInTheDocument();
    act(() =>
        socket().fire(
            'message:created',
            message('olive', 'Olive Hart', 'live one', new Date().toISOString()),
        ),
    );
    expect(await within(log()).findByText('live one')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText(hasText(typingText))).not.toBeInTheDocument());

    act(() =>
        socket().fire(
            'message:created',
            message('olive', 'Olive Hart', 'over here', new Date().toISOString(), {
                channelId: 'c2',
            }),
        ),
    );
    const randomLink = screen.getByRole('link', { name: /random/ });
    expect(
        await within(randomLink).findByLabelText(strings.nav.activity.unread),
    ).toBeInTheDocument();
});

it('never renders raw html or javascript links from markdown', async () => {
    setup([
        message(
            'olive',
            'Olive Hart',
            '<img src=x onerror=alert(1)> [click](javascript:alert(1)) [ok](https://example.com)',
            '2026-11-28T09:00:00Z',
        ),
    ]);
    await screen.findByRole('log');
    expect(log().querySelector('img')).toBeNull();
    expect(within(log()).getByRole('link', { name: 'ok' })).toHaveAttribute(
        'href',
        'https://example.com',
    );
    expect(within(log()).getByText('click').closest('a')?.getAttribute('href') ?? '').not.toMatch(
        /javascript/i,
    );
});

it('edits the last own message with the up arrow', async () => {
    const mine = message('u1', 'Ada', 'tpyo', '2026-11-28T09:00:00Z');
    const { socket } = setup([mine]);
    await screen.findByRole('log');
    socket().acks['message:edit'] = (input: { content: string }) => ({
        ...mine,
        content: input.content,
        editedAt: new Date().toISOString(),
    });
    const box = screen.getByRole('textbox', { name: s.composer.messageLabel('general') });
    await userEvent.click(box);
    await userEvent.keyboard('{ArrowUp}');
    expect(box).toHaveValue('tpyo');
    expect(screen.getByText(`✎ ${s.composer.editing}`)).toBeInTheDocument();
    await userEvent.clear(box);
    await userEvent.type(box, 'typo{Enter}');
    expect(socket().emitted.find(([e]) => e === 'message:edit')?.[1]).toEqual({
        messageId: mine.id,
        content: 'typo',
    });
    expect(await within(log()).findByText(s.message.edited)).toBeInTheDocument();
});

describe('mentions', () => {
    it('completes @names from members and sends a mention token', async () => {
        const { socket } = setup([]);
        await screen.findByRole('log');
        socket().acks['message:send'] = (input: { content: string }) =>
            message('u1', 'Ada', input.content, new Date().toISOString(), { mentions: ['olive'] });
        const box = screen.getByRole('textbox', { name: s.composer.messageLabel('general') });
        await userEvent.type(box, 'hey @oli');
        expect(screen.getByRole('listbox', { name: s.composer.mentions })).toHaveTextContent(
            '@Olive Hart',
        );
        await userEvent.keyboard('{Tab}');
        expect(box).toHaveValue('hey @Olive Hart ');
        await userEvent.type(box, 'look{Enter}');
        expect(socket().emitted.find(([e]) => e === 'message:send')?.[1]).toMatchObject({
            content: 'hey <@olive> look',
        });
        expect(await within(log()).findByText('@Olive Hart')).toBeInTheDocument();
    });

    it('highlights lines that mention me and counts mentions elsewhere', async () => {
        const { socket } = setup([
            message('olive', 'Olive Hart', '<@u1> look at this', '2026-11-28T09:00:00Z', {
                mentions: ['u1'],
            }),
        ]);
        await screen.findByRole('log');
        const chip = within(log()).getByText('@Ada');
        expect(chip.closest('[data-message-id]')).toHaveClass('bg-accent/10');

        act(() =>
            socket().fire(
                'message:created',
                message('olive', 'Olive Hart', 'over here <@u1>', new Date().toISOString(), {
                    channelId: 'c2',
                    mentions: ['u1'],
                }),
            ),
        );
        const randomLink = screen.getByRole('link', { name: /random/ });
        expect(
            await within(randomLink).findByLabelText(strings.nav.activity.mentions(1)),
        ).toHaveTextContent('@1');
        expect(
            await screen.findByText(
                hasText(
                    fill(strings.alerts.mentionedIn, { name: 'Olive Hart', channel: 'random' }),
                ),
            ),
        ).toBeInTheDocument();
    });
});

describe('image viewer', () => {
    it('opens from a preview, steps through images and closes', async () => {
        setup([
            message('olive', 'Olive Hart', 'first', '2026-11-28T09:00:00Z', {
                attachments: [image('a1', 'cover.png')],
            }),
            message('olive', 'Olive Hart', 'second', '2026-11-28T09:01:00Z', {
                attachments: [image('a2', 'back.png')],
            }),
        ]);
        await screen.findByRole('log');
        await userEvent.click(screen.getByRole('button', { name: s.message.view('cover.png') }));
        const dialog = await screen.findByRole('dialog', { name: 'cover.png' });
        expect(dialog).toHaveTextContent('1 / 2');
        await userEvent.keyboard('{ArrowRight}');
        expect(await screen.findByRole('dialog', { name: 'back.png' })).toHaveTextContent('2 / 2');
        await userEvent.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it('shows images as files when previews are off, and still opens the viewer', async () => {
        updatePrefs({ imagePreviews: false });
        setup([
            message('olive', 'Olive Hart', 'first', '2026-11-28T09:00:00Z', {
                attachments: [image('a1', 'cover.png')],
            }),
        ]);
        await screen.findByRole('log');
        expect(document.querySelector('img[alt="cover.png"]')).toBeNull();
        await userEvent.click(screen.getByRole('button', { name: s.message.view('cover.png') }));
        expect(await screen.findByRole('dialog', { name: 'cover.png' })).toBeInTheDocument();
        await userEvent.keyboard('{Escape}');
        updatePrefs({ imagePreviews: true });
    });
});

it('moves between messages with the arrow keys and reaches their actions from the keyboard', async () => {
    setup([
        message('olive', 'Olive Hart', 'first', '2026-11-28T09:00:00Z'),
        message('olive', 'Olive Hart', 'second', '2026-11-28T09:01:00Z'),
    ]);
    const list = await screen.findByRole('log', { name: s.list.label('general') });
    await within(list).findByText('second');
    const user = userEvent.setup();

    act(() => list.focus());
    const row = (text: string) => within(list).getByText(text).closest('[data-message-id]');
    expect(document.activeElement).toBe(row('second'));
    await user.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(row('first'));
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(row('second'));

    await user.tab();
    expect(row('second')!.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).toHaveAccessibleName(s.message.reply);
});

it('starts with a skip link that jumps to the message box', async () => {
    setup([message('olive', 'Olive Hart', 'hello', '2026-11-28T09:00:00Z')]);
    await screen.findByRole('log', { name: s.list.label('general') });
    const user = userEvent.setup();
    await user.tab();
    expect(document.activeElement).toHaveAccessibleName(strings.shell.skip);
    await user.keyboard('{Enter}');
    expect(document.activeElement).toHaveAttribute('data-composer');
});

it('says who reacted on a chip and lists them on a long press', async () => {
    setup([
        message('olive', 'Olive Hart', 'flowers', '2026-11-28T09:00:00Z', {
            reactions: [{ emoji: '🌸', userIds: ['olive', 'u1'] }],
        }),
    ]);
    const chip = await screen.findByRole('button', { name: /🌸 2/ });
    expect(chip).toHaveAccessibleName('🌸 2, Olive Hart and you reacted with 🌸');

    fireEvent.pointerDown(chip, { pointerType: 'touch' });
    const sheet = await screen.findByRole('dialog', { name: s.message.reactedWith('🌸') });
    expect(within(sheet).getByText('Olive Hart')).toBeInTheDocument();
    expect(within(sheet).getByText(s.message.reactionYouRow)).toBeInTheDocument();
});

describe('keys on a focused message', () => {
    const focusRow = async (text: string) => {
        const list = await screen.findByRole('log', { name: s.list.label('general') });
        const row = (await within(list).findByText(text)).closest<HTMLElement>(
            '[data-message-id]',
        )!;
        act(() => row.focus());
        return row;
    };
    const box = () => screen.getByRole('textbox', { name: s.composer.messageLabel('general') });

    it('replies with R and edits your own with E', async () => {
        setup([
            message('olive', 'Olive Hart', 'theirs', '2026-11-28T09:00:00Z'),
            message('u1', 'Ada', 'mine', '2026-11-28T09:01:00Z'),
        ]);
        const user = userEvent.setup();
        await focusRow('theirs');
        await user.keyboard('e');
        expect(box()).toHaveValue('');
        await user.keyboard('r');
        expect(box()).toHaveFocus();
        expect(
            screen.getByText(hasText(fill(s.composer.replyingTo, { name: 'Olive Hart' }))),
        ).toBeInTheDocument();
        await user.keyboard('{Escape}');
        await focusRow('mine');
        await user.keyboard('e');
        expect(box()).toHaveValue('mine');
        expect(screen.getByText(`✎ ${s.composer.editing}`)).toBeInTheDocument();
    });

    it('copies with C and reacts with +, coming back to the message', async () => {
        setup([message('olive', 'Olive Hart', 'copy me', '2026-11-28T09:00:00Z')]);
        const user = userEvent.setup();
        const row = await focusRow('copy me');
        await user.keyboard('c');
        // userEvent.setup() puts its own clipboard on navigator, which the app writes to.
        await waitFor(async () => expect(await navigator.clipboard.readText()).toBe('copy me'));
        await user.keyboard('+');
        const menu = await screen.findByRole('menu');
        expect(within(menu).getAllByRole('menuitem').length).toBeGreaterThan(0);
        await user.keyboard('{Escape}');
        await waitFor(() => expect(row).toHaveFocus());
    });

    it('deletes with Delete after a confirm, and Esc backs out of it', async () => {
        const { socket } = setup([
            message('u1', 'Ada', 'keep', '2026-11-28T09:00:00Z'),
            message('u1', 'Ada', 'drop', '2026-11-28T09:01:00Z'),
        ]);
        await screen.findByRole('log');
        socket().acks['message:delete'] = () => ({});
        const user = userEvent.setup();
        const row = await focusRow('drop');
        await user.keyboard('{Delete}');
        expect(screen.getByRole('button', { name: s.message.yes })).toHaveFocus();
        await user.keyboard('{Escape}');
        expect(row).toHaveFocus();
        expect(socket().emitted.some(([e]) => e === 'message:delete')).toBe(false);
        await user.keyboard('{Backspace}');
        await user.keyboard('{Enter}');
        await waitFor(() =>
            expect(socket().emitted.find(([e]) => e === 'message:delete')?.[1]).toEqual({
                messageId: row.dataset.messageId,
            }),
        );
        expect(document.activeElement).toHaveTextContent('keep');
    });
});
