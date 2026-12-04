import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryHistory } from '@tanstack/react-router';
import { afterEach, beforeEach, describe, vi } from 'vitest';
import type { Channel, Member, Message } from '@petal/protocol';
import { strings } from '@petal/strings';
import { Root } from '#app/Root';
import { createAppRouter } from '#app/router';
import { createServices } from '#app/lib/services';
import { closeOverlay } from '#app/lib/overlays';
import { sidePanel } from '#app/lib/panels';
import { ada, fakeApi, fakeAuth, platform, serverDetail, sockets } from '#app/test/fakes';
import { hasText } from '#app/test/text';

vi.mock('#app/lib/socket', async () => (await import('#app/test/fakes')).mockSocketModule());

const s = strings.chat;
const general: Channel = {
    id: 'c1',
    serverId: 's1',
    type: 'text',
    name: 'general',
    topic: 'seeds and swaps',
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

let seq = 0;
const message = (authorId: string, authorName: string, content: string): Message => ({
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
    createdAt: '2026-11-28T09:00:00Z',
});

function setup(history: Message[], at = '/servers/s1/c1', extra = {}) {
    const server = { id: 's1', name: 'Garden', icon: null, ownerId: 'olive' };
    const api = fakeApi({
        'GET /api/me': ada,
        'GET /api/servers': [server],
        'GET /api/servers/s1': serverDetail(server, [general]),
        'GET /api/servers/s1/members': [member('u1', 'Ada'), member('olive', 'Olive Hart')],
        'GET /api/servers/s1/reads': [],
        'GET /api/channels/c1/messages?limit=50': { messages: history, hasMore: false },
        ...extra,
    });
    const services = createServices(platform, { api, auth: fakeAuth() });
    const router = createAppRouter(services, createMemoryHistory({ initialEntries: [at] }));
    render(<Root services={services} router={router} />);
    return { socket: () => sockets.at(-1)!, router };
}

const log = () => screen.getByRole('log', { name: s.list.label('general') });
const box = () => screen.getByRole('textbox', { name: s.composer.messageLabel('general') });
const row = (text: string) => within(log()).getByText(text).closest('[data-message-id]')!;

describe('on a phone', () => {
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
        closeOverlay();
    });

    it('opens a sheet on long-press instead of a hover toolbar', async () => {
        const user = userEvent.setup();
        const writeText = vi.fn(async () => {});
        Object.defineProperty(navigator, 'clipboard', {
            value: { writeText },
            configurable: true,
        });
        const { socket } = setup([message('olive', 'Olive Hart', 'tomatoes **soon**')]);
        await within(await screen.findByRole('log')).findByText('soon');
        expect(within(log()).queryByRole('button', { name: s.message.reply })).toBeNull();

        fireEvent.contextMenu(row('soon'));
        const sheet = await screen.findByRole('dialog', { name: /Olive Hart/ });
        expect(within(sheet).getByRole('menuitem', { name: s.message.reply })).toBeInTheDocument();
        expect(
            within(sheet).getByRole('menuitem', { name: s.message.replyInThread }),
        ).toBeInTheDocument();
        expect(within(sheet).queryByRole('menuitem', { name: strings.common.edit })).toBeNull();
        expect(within(sheet).queryByRole('menuitem', { name: strings.common.delete })).toBeNull();

        socket().acks['reaction:toggle'] = () => [{ emoji: '🌸', userIds: ['u1'] }];
        await user.click(within(sheet).getByRole('button', { name: s.message.reactWith('🌸') }));
        expect(socket().emitted).toContainEqual([
            'reaction:toggle',
            expect.objectContaining({ emoji: '🌸' }),
        ]);

        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        fireEvent.contextMenu(row('soon'));
        await user.click(
            within(await screen.findByRole('dialog')).getByRole('menuitem', {
                name: s.message.copy,
            }),
        );
        await waitFor(() => expect(writeText).toHaveBeenCalledWith('tomatoes **soon**'));
    });

    it('opens the message sheet from the hover button for a mouse at phone width', async () => {
        const user = userEvent.setup();
        setup([message('olive', 'Olive Hart', 'tomatoes soon')]);
        await within(await screen.findByRole('log')).findByText('tomatoes soon');
        await user.click(within(log()).getByRole('button', { name: s.message.actions }));
        expect(await screen.findByRole('dialog', { name: /Olive Hart/ })).toBeInTheDocument();
    });

    it('selects a message from its sheet and leaves links to the browser', async () => {
        const user = userEvent.setup();
        setup([message('olive', 'Olive Hart', 'seeds at https://example.com/seeds')]);
        const link = await within(await screen.findByRole('log')).findByRole('link');

        expect(fireEvent.contextMenu(link)).toBe(true);
        expect(screen.queryByRole('dialog')).toBeNull();

        const line = link.closest('[data-message-id]')!;
        expect(line).toHaveClass('select-none');
        fireEvent.contextMenu(line);
        await user.click(
            within(await screen.findByRole('dialog')).getByRole('menuitem', {
                name: s.message.selectText,
            }),
        );
        await waitFor(() => expect(window.getSelection()?.toString()).toContain('seeds at'));
        expect(line).not.toHaveClass('select-none');

        fireEvent.pointerDown(box());
        await waitFor(() => expect(line).toHaveClass('select-none'));
    });

    it('shows a format bar for a selection and keeps it selected after bold', async () => {
        const user = userEvent.setup();
        setup([]);
        await screen.findByRole('log');
        const input = box() as HTMLTextAreaElement;
        await user.type(input, 'make this bold');
        input.setSelectionRange(5, 9);
        fireEvent.select(input);
        const bar = await screen.findByRole('toolbar', { name: s.composer.formatBar });
        await user.click(within(bar).getByRole('button', { name: s.formatting.rows.bold.label }));
        expect(input).toHaveValue('make **this** bold');
        expect([input.selectionStart, input.selectionEnd]).toEqual([7, 11]);
    });

    it('offers attach and formatting help behind the + button', async () => {
        const user = userEvent.setup();
        setup([]);
        await screen.findByRole('log');
        await user.click(screen.getByRole('button', { name: s.composer.add }));
        const sheet = await screen.findByRole('dialog', { name: s.composer.add });
        expect(
            within(sheet).getByRole('menuitem', { name: s.composer.attach }),
        ).toBeInTheDocument();
        await user.click(within(sheet).getByRole('menuitem', { name: s.composer.formattingHelp }));
        expect(await screen.findByRole('dialog', { name: s.formatting.title })).toBeInTheDocument();
    });

    it('edits and deletes your own message from its sheet, deleting after a confirm', async () => {
        const user = userEvent.setup();
        const { socket } = setup([message('u1', 'Ada', 'my note')]);
        await within(await screen.findByRole('log')).findByText('my note');

        fireEvent.contextMenu(row('my note'));
        const sheet = await screen.findByRole('dialog', { name: /Ada/ });
        expect(
            within(sheet).getByRole('menuitem', { name: strings.common.edit }),
        ).toBeInTheDocument();
        await user.click(within(sheet).getByRole('menuitem', { name: strings.common.delete }));

        const confirm = await screen.findByRole('dialog', { name: s.message.deleteTitle });
        expect(socket().emitted.some(([e]) => e === 'message:delete')).toBe(false);
        await user.click(within(confirm).getByRole('button', { name: strings.common.delete }));
        await waitFor(() =>
            expect(socket().emitted.some(([e]) => e === 'message:delete')).toBe(true),
        );
    });

    it('sends with Enter or the send button, which shows once there is text', async () => {
        const user = userEvent.setup();
        const { socket } = setup([]);
        await screen.findByRole('log');
        expect(screen.queryByRole('button', { name: s.composer.send })).toBeNull();

        await user.type(box(), 'first{Enter}');
        await waitFor(() =>
            expect(socket().emitted.filter(([e]) => e === 'message:send')).toHaveLength(1),
        );
        await user.type(box(), 'second');
        await user.click(screen.getByRole('button', { name: s.composer.send }));
        await waitFor(() =>
            expect(socket().emitted.filter(([e]) => e === 'message:send')).toHaveLength(2),
        );
    });

    it('picks a mention with a tap and shows no keyboard hints', async () => {
        const user = userEvent.setup();
        setup([]);
        await screen.findByRole('log');
        await user.type(box(), 'hi @ol');
        const list = screen.getByRole('listbox', { name: s.composer.mentions });
        expect(within(list).queryByText(/Tab insert/i)).toBeNull();
        const olive = within(list).getByRole('option', { name: /Olive Hart/ });
        expect(olive).toHaveTextContent('@olivehart');
        fireEvent.touchEnd(olive);
        expect(box()).toHaveValue('hi @Olive Hart ');
    });

    it('offers a jump to new messages that arrived while scrolled up', async () => {
        const { socket } = setup([message('olive', 'Olive Hart', 'older')]);
        await within(await screen.findByRole('log')).findByText('older');
        const el = log();
        Object.defineProperties(el, {
            scrollHeight: { value: 2000, configurable: true },
            clientHeight: { value: 400, configurable: true },
        });
        el.scrollTop = 0;
        el.scrollTo = vi.fn();
        fireEvent.scroll(el);

        act(() => socket().fire('message:created', message('olive', 'Olive Hart', 'newer')));
        const jump = await screen.findByRole('button', { name: new RegExp(s.list.jumpNew(1)) });
        fireEvent.click(jump);
        expect(el.scrollTo).toHaveBeenCalled();
    });

    it('puts the topic under the name and members in the header sheet', async () => {
        const user = userEvent.setup();
        setup([]);
        await screen.findByRole('log');
        expect(screen.getByRole('heading', { name: /general/ })).toBeInTheDocument();
        expect(screen.getByText('seeds and swaps')).toBeInTheDocument();
        await user.click(
            screen.getByRole('button', { name: strings.nav.channel.actionsFor('general') }),
        );
        const sheet = await screen.findByRole('dialog', { name: /general/ });
        await user.click(within(sheet).getByRole('menuitem', { name: /Members/ }));
        expect(
            await screen.findByRole('complementary', { name: strings.servers.members.title }),
        ).toBeInTheDocument();
    });

    it('opens a thread as a page with the root on top and a way back', async () => {
        const user = userEvent.setup();
        const root = message('olive', 'Olive Hart', 'thread root');
        const { router } = setup([root], `/servers/s1/c1?thread=${root.id}`, {
            [`GET /api/messages/${root.id}/thread?limit=50`]: {
                root,
                messages: [],
                hasMore: false,
            },
        });
        const thread = await screen.findByRole('complementary', { name: s.thread.label });
        expect(within(thread).getByText(hasText('#general'))).toBeInTheDocument();
        expect(within(thread).getByText(s.list.noReplies)).toBeInTheDocument();
        await user.click(
            within(thread).getByRole('button', {
                name: strings.shell.panel.close(s.thread.label),
            }),
        );
        await waitFor(() => expect(router.state.location.search).toEqual({}));
    });

    it('opens a member sheet with their card and what you may do', async () => {
        const user = userEvent.setup();
        setup([]);
        await screen.findByRole('log');
        await user.click(
            screen.getByRole('button', { name: strings.nav.channel.actionsFor('general') }),
        );
        await user.click(
            within(await screen.findByRole('dialog', { name: /general/ })).getByRole('menuitem', {
                name: /Members/,
            }),
        );
        const list = await screen.findByRole('complementary', {
            name: strings.servers.members.title,
        });
        expect(within(list).getByText(hasText('Garden · 2'))).toBeInTheDocument();
        await user.click(within(list).getByRole('button', { name: /Olive Hart/ }));
        const sheet = await screen.findByRole('dialog', { name: /Olive Hart/ });
        expect(within(sheet).getByText('@olivehart')).toBeInTheDocument();
        expect(
            within(sheet).getByRole('menuitem', { name: strings.servers.members.sendMessage }),
        ).toBeInTheDocument();
        expect(
            within(sheet).queryByRole('menuitem', { name: strings.servers.members.kick }),
        ).toBeNull();
    });
});

it('opens members over an open thread on desktop', async () => {
    const user = userEvent.setup();
    sidePanel.set(false);
    const root = message('olive', 'Olive Hart', 'thread root');
    setup([root], `/servers/s1/c1?thread=${root.id}`, {
        [`GET /api/messages/${root.id}/thread?limit=50`]: { root, messages: [], hasMore: false },
    });
    expect(await screen.findByRole('complementary', { name: s.thread.label })).toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: /Members/ });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');

    await user.click(toggle);
    expect(
        await screen.findByRole('complementary', { name: strings.servers.members.title }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('complementary', { name: s.thread.label })).toBeNull();
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
});
