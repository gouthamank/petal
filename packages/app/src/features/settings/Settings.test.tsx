import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryHistory } from '@tanstack/react-router';
import { afterEach, vi } from 'vitest';
import { Root } from '#app/Root';
import { createAppRouter } from '#app/router';
import { prefs, updatePrefs } from '#app/lib/prefs';
import { createServices } from '#app/lib/services';
import { ada, fakeApi, fakeAuth, platform } from '#app/test/fakes';

vi.mock('#app/lib/socket', async () => (await import('#app/test/fakes')).mockSocketModule());

afterEach(() => updatePrefs({ messageLayout: 'tree' }));

function setup(path = '/settings') {
    const api = fakeApi({ 'GET /api/me': ada, 'GET /api/servers': [] });
    const services = createServices(platform, { api, auth: fakeAuth() });
    const router = createAppRouter(services, createMemoryHistory({ initialEntries: [path] }));
    render(<Root services={services} router={router} />);
    return router;
}

it('opens on profile and switches tabs through the url', async () => {
    const router = setup();
    const tabs = await screen.findByRole('tablist', { name: 'Settings sections' });
    expect(within(tabs).getByRole('tab', { name: /profile/ })).toHaveAttribute(
        'aria-selected',
        'true',
    );
    expect(screen.getByRole('button', { name: /sign out/ })).toBeInTheDocument();

    await userEvent.setup().click(within(tabs).getByRole('tab', { name: /appearance/ }));
    await waitFor(() => expect(router.state.location.search).toEqual({ tab: 'appearance' }));
    expect(screen.queryByRole('button', { name: /sign out/ })).not.toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Message layout' })).toBeInTheDocument();
});

it('picks a message layout from its preview card', async () => {
    setup('/settings?tab=appearance');
    const group = await screen.findByRole('radiogroup', { name: 'Message layout' });
    expect(within(group).getByRole('radio', { name: 'tree' })).toHaveAttribute(
        'aria-checked',
        'true',
    );
    const boxed = within(group).getByRole('radio', { name: 'boxed' });
    await userEvent.setup().click(boxed);
    expect(prefs.get().messageLayout).toBe('boxed');
    expect(boxed).toHaveAttribute('aria-checked', 'true');

    boxed.focus();
    await userEvent.setup().keyboard('{ArrowRight}');
    expect(prefs.get().messageLayout).toBe('inline');
});
