import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryHistory } from '@tanstack/react-router';
import { afterEach, beforeEach, describe, vi } from 'vitest';
import type { Dm } from '@petal/protocol';
import { strings } from '@petal/strings';
import { Root } from '#app/Root';
import { createAppRouter } from '#app/router';
import { incomingCalls } from '#app/lib/calls';
import { createServices } from '#app/lib/services';
import { idleVoice, voice } from '#app/voice/store';
import { ada, fakeApi, fakeAuth, platform, sockets } from '#app/test/fakes';

vi.mock('#app/lib/socket', async () => (await import('#app/test/fakes')).mockSocketModule());
vi.mock('#app/voice/controller', async (orig) => ({
    ...(await orig<typeof import('#app/voice/controller')>()),
    joinVoice: vi.fn(async () => {}),
}));
const controller = await import('#app/voice/controller');

const s = strings.dms;
const june = { userId: 'u2', name: 'June', username: 'june', image: null };
const me = { userId: ada.id, name: ada.name, username: ada.username, image: null };
const dm: Dm = {
    id: 'd1',
    kind: 'dm',
    name: null,
    participants: [me, june],
    lastMessageId: null,
    lastReadId: null,
    activeAt: '2026-01-02T00:00:00.000Z',
    preview: null,
};

afterEach(() => {
    vi.unstubAllGlobals();
    voice.set(idleVoice);
    incomingCalls.set([]);
});

function setup(at = '/dm/d1') {
    const api = fakeApi({
        'GET /api/me': ada,
        'GET /api/servers': [],
        'GET /api/dms': [dm],
        'GET /api/channels/d1/messages?limit=50': { messages: [], hasMore: false },
    });
    const services = createServices(platform, { api, auth: fakeAuth() });
    const router = createAppRouter(services, createMemoryHistory({ initialEntries: [at] }));
    render(<Root services={services} router={router} />);
    return { router };
}

it('starts a call on its own page and keeps the conversation free of it', async () => {
    const user = userEvent.setup();
    const { router } = setup();
    await screen.findByRole('log');
    await user.click(screen.getByRole('button', { name: new RegExp(s.page.call) }));
    expect(controller.joinVoice).toHaveBeenCalled();
    await waitFor(() => expect(router.state.location.pathname).toBe('/dm/d1/call'));
    expect(screen.queryByRole('log')).toBeNull();

    await user.click(await screen.findByRole('button', { name: s.page.openChat }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/dm/d1'));
    expect(await screen.findByRole('log')).toBeInTheDocument();
});

it('opens the call page from the call bar while in a DM call', async () => {
    const user = userEvent.setup();
    const { router } = setup();
    await screen.findByRole('log');
    act(() =>
        voice.set({
            ...idleVoice,
            status: 'connected',
            channelId: 'd1',
            serverId: null,
            since: Date.now(),
        }),
    );
    const bar = await screen.findByRole('region', { name: strings.voice.bar.region });
    expect(screen.getByRole('button', { name: new RegExp(s.page.openCall) })).toBeInTheDocument();
    await user.click(within(bar).getByRole('button', { name: strings.voice.bar.open('June') }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/dm/d1/call'));
    expect(screen.getByRole('button', { name: s.page.openChat })).toBeInTheDocument();
});

describe('on a phone', () => {
    beforeEach(() =>
        vi.stubGlobal('matchMedia', (query: string) => ({
            matches: query.includes('(max-width: 640px)'),
            media: query,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
        })),
    );

    const ring = () =>
        act(() =>
            incomingCalls.set([{ channelId: 'd1', userId: 'u2', name: 'June', at: Date.now() }]),
        );

    it('declines an incoming call with a swipe', async () => {
        setup('/');
        await screen.findByRole('tablist');
        ring();
        const banner = await screen.findByRole('alertdialog', { name: s.incoming.label('June') });
        fireEvent.pointerDown(banner, { clientX: 100, pointerId: 1 });
        fireEvent.pointerMove(banner, { clientX: 260, pointerId: 1 });
        fireEvent.pointerUp(banner, { clientX: 260, pointerId: 1 });
        fireEvent.transitionEnd(banner, { propertyName: 'transform' });
        await waitFor(() =>
            expect(sockets.at(-1)!.emitted).toContainEqual(['call:decline', { channelId: 'd1' }]),
        );
        expect(screen.queryByRole('alertdialog')).toBeNull();
    });

    it('accepts an incoming call into the call page', async () => {
        const user = userEvent.setup();
        const { router } = setup('/');
        await screen.findByRole('tablist');
        ring();
        const banner = await screen.findByRole('alertdialog', { name: s.incoming.label('June') });
        await user.click(within(banner).getByRole('button', { name: s.incoming.accept }));
        await waitFor(() => expect(router.state.location.pathname).toBe('/dm/d1/call'));
        expect(controller.joinVoice).toHaveBeenCalled();
    });
});
