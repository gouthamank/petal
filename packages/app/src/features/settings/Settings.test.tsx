import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryHistory } from '@tanstack/react-router';
import { afterEach, vi } from 'vitest';
import { strings } from '@petal/strings';
import { Root } from '#app/Root';
import { createAppRouter } from '#app/router';
import { prefs, updatePrefs } from '#app/lib/prefs';
import { createServices } from '#app/lib/services';
import { ada, fakeApi, fakeAuth, platform } from '#app/test/fakes';

const s = strings.settings;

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
    const tabs = await screen.findByRole('tablist', { name: s.sections });
    expect(within(tabs).getByRole('tab', { name: s.tabs.profile })).toHaveAttribute(
        'aria-selected',
        'true',
    );
    expect(screen.getByRole('button', { name: s.account.signOut })).toBeInTheDocument();

    await userEvent.setup().click(within(tabs).getByRole('tab', { name: s.tabs.appearance }));
    await waitFor(() => expect(router.state.location.search).toEqual({ tab: 'appearance' }));
    expect(screen.queryByRole('button', { name: s.account.signOut })).not.toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: s.messages.layout })).toBeInTheDocument();
});

it('picks a message layout from its preview card', async () => {
    setup('/settings?tab=appearance');
    const group = await screen.findByRole('radiogroup', { name: s.messages.layout });
    expect(within(group).getByRole('radio', { name: s.messages.layouts.tree })).toHaveAttribute(
        'aria-checked',
        'true',
    );
    const boxed = within(group).getByRole('radio', { name: s.messages.layouts.boxed });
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
    await user.click(await screen.findByRole('radio', { name: new RegExp(s.theme.modes.light) }));
    const light = screen.getByRole('radiogroup', { name: s.theme.schemeTheme.light });
    await user.click(within(light).getByRole('radio', { name: new RegExp(s.theme.names.sand) }));
    expect(document.documentElement.dataset.theme).toBe('sand');
    expect(
        within(light).getByRole('radio', { name: new RegExp(s.theme.names.sand) }),
    ).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText(s.theme.inUse)).toBeInTheDocument();
    expect(screen.getByText(s.theme.usedWhenSwitched.dark)).toBeInTheDocument();

    const dark = screen.getByRole('radiogroup', { name: s.theme.schemeTheme.dark });
    await user.click(within(dark).getByRole('radio', { name: new RegExp(s.theme.names.midnight) }));
    expect(document.documentElement.dataset.theme).toBe('sand');
    await user.click(screen.getByRole('radio', { name: new RegExp(s.theme.modes.dark) }));
    expect(document.documentElement.dataset.theme).toBe('midnight');
});

it('shows the colour themes only for the tui style', async () => {
    setup('/settings?tab=appearance');
    const user = userEvent.setup();
    const style = await screen.findByRole('radiogroup', { name: s.theme.style });
    expect(
        within(style)
            .getAllByRole('radio')
            .map((r) => r.textContent),
    ).toEqual([
        expect.stringContaining(s.theme.styles.tui),
        expect.stringContaining(s.theme.styles.luna),
        expect.stringContaining(s.theme.styles.modern),
    ]);
    await user.click(within(style).getByRole('radio', { name: new RegExp(s.theme.styles.modern) }));
    expect(document.documentElement.dataset.skin).toBe('modern');
    expect(
        screen.queryByRole('radiogroup', { name: s.theme.schemeTheme.dark }),
    ).not.toBeInTheDocument();
    await user.click(within(style).getByRole('radio', { name: new RegExp(s.theme.styles.tui) }));
    expect(screen.getByRole('radiogroup', { name: s.theme.schemeTheme.dark })).toBeInTheDocument();
});

it('limits luna and modern to the layouts and options that apply to them', async () => {
    updatePrefs({ messageLayout: 'boxed' });
    setup('/settings?tab=appearance');
    const user = userEvent.setup();
    expect(await screen.findByRole('radiogroup', { name: s.text.font })).toBeInTheDocument();
    const style = screen.getByRole('radiogroup', { name: s.theme.style });
    await user.click(within(style).getByRole('radio', { name: new RegExp(s.theme.styles.luna) }));
    expect(screen.queryByRole('radiogroup', { name: s.text.font })).not.toBeInTheDocument();
    const layouts = screen.getByRole('radiogroup', { name: s.messages.layout });
    expect(
        within(layouts)
            .getAllByRole('radio')
            .map((r) => r.getAttribute('aria-label')),
    ).toEqual([s.messages.layouts.grouped, s.messages.layouts.inline]);
    expect(
        within(layouts).getByRole('radio', { name: s.messages.layouts.grouped }),
    ).toHaveAttribute('aria-checked', 'true');
    await user.click(within(style).getByRole('radio', { name: new RegExp(s.theme.styles.tui) }));
    expect(prefs.get().messageLayout).toBe('boxed');
});
