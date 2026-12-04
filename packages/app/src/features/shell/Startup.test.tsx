import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryHistory } from '@tanstack/react-router';
import { afterEach, vi } from 'vitest';
import { strings } from '@petal/strings';
import { Root } from '#app/Root';
import { createAppRouter } from '#app/router';
import { ApiError } from '#app/lib/api';
import { installReporter, reportError, resetReporterForTests } from '#app/lib/report';
import { createServices } from '#app/lib/services';
import { quietErrors } from '#app/test/quiet';
import {
    ada,
    apiCalls,
    fakeApi,
    fakeAuth,
    FakeSocket,
    platform,
    readyFromRoutes,
    serverDetail,
    sockets,
    unauthorized,
} from '#app/test/fakes';

vi.mock('#app/lib/socket', async () => (await import('#app/test/fakes')).mockSocketModule());

const garden = { id: 's1', name: 'Garden', icon: null, ownerId: 'o' };
const shed = { id: 's2', name: 'Shed', icon: null, ownerId: 'o' };
const channel = (id: string, serverId: string) => ({
    id,
    serverId,
    type: 'text' as const,
    name: 'general',
    topic: null,
    position: 0,
});

function setup() {
    const api = fakeApi({
        'GET /api/me': ada,
        'GET /api/servers': [garden, shed],
        'GET /api/servers/s1': serverDetail(garden, [channel('c1', 's1')]),
        'GET /api/servers/s2': serverDetail(shed, [channel('c2', 's2')]),
        'GET /api/servers/s1/reads': [],
        'GET /api/servers/s2/reads': [],
    });
    const services = createServices(platform, { api, auth: fakeAuth() });
    const router = createAppRouter(services, createMemoryHistory({ initialEntries: ['/'] }));
    render(<Root services={services} router={router} />);
    return { services };
}

const switcher = () => screen.findByRole('link', { name: /Garden/ });

afterEach(() => {
    FakeSocket.autoReady = true;
});

it('loads everything from the ready snapshot with a single request', async () => {
    setup();
    await switcher();
    expect(screen.getByRole('link', { name: /Shed/ })).toBeInTheDocument();
    expect(apiCalls).toEqual(['GET /api/me']);
});

it('draws the shell at once and shows the placeholder only if ready is slow', async () => {
    FakeSocket.autoReady = false;
    setup();
    expect(await screen.findByRole('navigation', { name: strings.nav.label })).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: strings.common.loading })).not.toBeInTheDocument();
    expect(
        (await screen.findAllByRole('status', { name: strings.common.loading })).length,
    ).toBeGreaterThan(0);

    act(() => sockets.at(-1)!.fire('ready', readyFromRoutes()));
    expect(await switcher()).toBeInTheDocument();
    await waitFor(() =>
        expect(
            screen.queryByRole('status', { name: strings.common.loading }),
        ).not.toBeInTheDocument(),
    );
    expect(apiCalls).toEqual(['GET /api/me']);
});

it('refreshes from ready on reconnect without refetching servers', async () => {
    setup();
    await switcher();
    const socket = sockets.at(-1)!;
    act(() => socket.fire('disconnect'));
    act(() =>
        socket.fire('ready', {
            ...readyFromRoutes(),
            servers: [serverDetail(garden, [channel('c1', 's1')])],
        }),
    );
    await waitFor(() =>
        expect(screen.queryByRole('link', { name: /Shed/ })).not.toBeInTheDocument(),
    );
    expect(apiCalls.filter((c) => c.startsWith('GET /api/servers'))).toEqual([]);
});

it('shows a retrying screen when the server is unreachable and recovers on its own', async () => {
    quietErrors('Failed to fetch');
    let up = false;
    const api = fakeApi({
        'GET /api/me': () => {
            if (!up) throw new ApiError(0, 'NETWORK', 'Failed to fetch');
            return ada;
        },
        'GET /api/servers': [],
    });
    const services = createServices(platform, { api, auth: fakeAuth() });
    const router = createAppRouter(services, createMemoryHistory({ initialEntries: ['/'] }));
    render(<Root services={services} router={router} />);

    expect(
        await screen.findByText(strings.shell.unreachable.title, {}, { timeout: 4000 }),
    ).toBeInTheDocument();
    up = true;
    await userEvent.click(screen.getByRole('button', { name: strings.shell.unreachable.retry }));
    expect(await screen.findByRole('navigation', { name: strings.nav.label })).toBeInTheDocument();
});

it('signs out with a notice when the socket reports an expired session', async () => {
    const signOut = vi.fn(async () => ({}));
    let expired = false;
    const api = fakeApi({
        'GET /api/me': () => (expired ? unauthorized() : ada),
        'GET /api/servers': [],
    });
    const services = createServices(platform, { api, auth: fakeAuth({ signOut }) });
    const router = createAppRouter(services, createMemoryHistory({ initialEntries: ['/'] }));
    render(<Root services={services} router={router} />);
    await screen.findByRole('navigation', { name: strings.nav.label });

    expired = true;
    act(() => sockets.at(-1)!.fire('connect_error', new Error('UNAUTHORIZED')));
    expect(await screen.findByText(strings.auth.signIn.notices.expired)).toBeInTheDocument();
    expect(signOut).toHaveBeenCalled();
    expect(router.state.location.pathname).toBe('/sign-in');
});

it('reports a crash once, and leaves being offline alone', async () => {
    quietErrors('boom');
    const sent = vi.fn(
        async (_url: string, _init: RequestInit) => new Response(null, { status: 204 }),
    );
    vi.stubGlobal('fetch', sent);
    const api = fakeApi({
        'GET /api/me': () => {
            throw new Error('boom');
        },
    });
    const services = createServices(platform, { api, auth: fakeAuth() });
    installReporter(platform, services.tokens);
    const router = createAppRouter(services, createMemoryHistory({ initialEntries: ['/'] }));
    render(<Root services={services} router={router} />);

    // The failed /api/me is retried once before the route gives up.
    expect(
        await screen.findByText(strings.shell.crashed.title, undefined, { timeout: 5000 }),
    ).toBeInTheDocument();
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(1));
    const [url, init] = sent.mock.calls[0]!;
    expect(url).toMatch(/\/api\/client-errors$/);
    expect(JSON.parse(init.body as string)).toMatchObject({ message: 'boom', source: 'boundary' });

    reportError(new Error('boom'), 'window');
    reportError(new ApiError(0, 'NETWORK', 'Failed to fetch'), 'rejection');
    expect(sent).toHaveBeenCalledTimes(1);

    resetReporterForTests();
    vi.unstubAllGlobals();
});
