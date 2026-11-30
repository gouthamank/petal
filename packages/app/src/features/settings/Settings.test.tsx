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

afterEach(() =>
    updatePrefs({
        skin: 'tui',
        messageLayout: 'tree',
        themeMode: 'system',
        darkTheme: 'ink',
        lightTheme: 'paper',
    }),
);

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

it('switches theme mode and picks a theme for each scheme', async () => {
    setup('/settings?tab=appearance');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('radio', { name: /always light/ }));
    const light = screen.getByRole('radiogroup', { name: 'light theme' });
    await user.click(within(light).getByRole('radio', { name: /sand/ }));
    expect(document.documentElement.dataset.theme).toBe('sand');
    expect(within(light).getByRole('radio', { name: /sand/ })).toHaveAttribute(
        'aria-checked',
        'true',
    );
    expect(screen.getByText('in use now')).toBeInTheDocument();
    expect(screen.getByText(/used when you switch to dark/)).toBeInTheDocument();

    const dark = screen.getByRole('radiogroup', { name: 'dark theme' });
    await user.click(within(dark).getByRole('radio', { name: /midnight/ }));
    expect(document.documentElement.dataset.theme).toBe('sand');
    await user.click(screen.getByRole('radio', { name: /always dark/ }));
    expect(document.documentElement.dataset.theme).toBe('midnight');
});

it('shows the colour themes only for the tui style', async () => {
    setup('/settings?tab=appearance');
    const user = userEvent.setup();
    const style = await screen.findByRole('radiogroup', { name: 'Style' });
    expect(
        within(style)
            .getAllByRole('radio')
            .map((r) => r.textContent),
    ).toEqual([
        expect.stringMatching(/tui/),
        expect.stringMatching(/luna/),
        expect.stringMatching(/modern/),
    ]);
    await user.click(within(style).getByRole('radio', { name: /modern/ }));
    expect(document.documentElement.dataset.skin).toBe('modern');
    expect(screen.queryByRole('radiogroup', { name: 'dark theme' })).not.toBeInTheDocument();
    await user.click(within(style).getByRole('radio', { name: /tui/ }));
    expect(screen.getByRole('radiogroup', { name: 'dark theme' })).toBeInTheDocument();
});

it('limits luna and modern to the layouts and options that apply to them', async () => {
    updatePrefs({ messageLayout: 'boxed' });
    setup('/settings?tab=appearance');
    const user = userEvent.setup();
    expect(await screen.findByRole('radiogroup', { name: 'Font' })).toBeInTheDocument();
    const style = screen.getByRole('radiogroup', { name: 'Style' });
    await user.click(within(style).getByRole('radio', { name: /luna/ }));
    expect(screen.queryByRole('radiogroup', { name: 'Font' })).not.toBeInTheDocument();
    const layouts = screen.getByRole('radiogroup', { name: 'Message layout' });
    expect(
        within(layouts)
            .getAllByRole('radio')
            .map((r) => r.getAttribute('aria-label')),
    ).toEqual(['avatars', 'inline']);
    expect(within(layouts).getByRole('radio', { name: 'avatars' })).toHaveAttribute(
        'aria-checked',
        'true',
    );
    await user.click(within(style).getByRole('radio', { name: /tui/ }));
    expect(prefs.get().messageLayout).toBe('boxed');
});
