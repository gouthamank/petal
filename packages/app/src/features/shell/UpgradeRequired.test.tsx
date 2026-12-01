import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryHistory } from '@tanstack/react-router';
import { afterEach, beforeEach, vi } from 'vitest';
import { PROTOCOL } from '@petal/protocol';
import { strings } from '@petal/strings';
import { Root } from '#app/Root';
import { createAppRouter } from '#app/router';
import { createServices } from '#app/lib/services';
import { newerAvailable, upgradeRequired } from '#app/lib/upgrade';
import type { Platform } from '#app/platform/types';
import { ada, fakeApi, fakeAuth, platform, readyFromRoutes, sockets } from '#app/test/fakes';

vi.mock('#app/lib/socket', async () => (await import('#app/test/fakes')).mockSocketModule());

const s = strings.shell.upgrade;

function setup(overrides: Partial<Platform> = {}) {
    const api = fakeApi({ 'GET /api/me': ada, 'GET /api/servers': [], 'GET /api/dms': [] });
    const services = createServices({ ...platform, ...overrides }, { api, auth: fakeAuth() });
    const router = createAppRouter(services, createMemoryHistory({ initialEntries: ['/'] }));
    render(<Root services={services} router={router} />);
}

const refuse = () =>
    act(() => sockets.at(-1)!.fire('connect_error', new Error('UPGRADE_REQUIRED')));

beforeEach(() => sessionStorage.setItem('petal.upgradeReloaded', '1'));
afterEach(() => {
    upgradeRequired.set(false);
    newerAvailable.set(false);
});

it('stops the web app and offers a reload when the server refuses this build', async () => {
    setup();
    await waitFor(() => expect(sockets.length).toBeGreaterThan(0));
    refuse();
    expect(await screen.findByText(s.webBody)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: s.reload })).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).toBeNull();
});

it('downloads and installs the update on desktop', async () => {
    let ready: (version: string) => void = () => {};
    const install = vi.fn();
    setup({
        kind: 'desktop',
        updates: {
            onReady: (l) => {
                ready = l;
                return () => {};
            },
            install,
            check: vi.fn(async () => 'downloading' as const),
        },
    });
    await waitFor(() => expect(sockets.length).toBeGreaterThan(0));
    refuse();
    expect(await screen.findByText(s.downloading)).toBeInTheDocument();
    act(() => ready('9.9.9'));
    await userEvent.click(await screen.findByRole('button', { name: s.restart }));
    expect(install).toHaveBeenCalled();
});

it('points to the download page when the desktop update cannot install itself', async () => {
    setup({
        kind: 'desktop',
        updates: { onReady: () => () => {}, install: vi.fn(), check: async () => 'error' as const },
    });
    await waitFor(() => expect(sockets.length).toBeGreaterThan(0));
    refuse();
    expect(await screen.findByRole('link', { name: s.download })).toBeInTheDocument();
});

it('only nudges when the server is newer but still accepts this build', async () => {
    setup();
    await screen.findByRole('navigation', { name: strings.nav.label });
    act(() => sockets.at(-1)!.fire('ready', { ...readyFromRoutes(), protocol: PROTOCOL + 1 }));
    expect(await screen.findByRole('button', { name: /Petal was updated/ })).toBeInTheDocument();
    expect(screen.queryByText(s.webBody)).toBeNull();
});
