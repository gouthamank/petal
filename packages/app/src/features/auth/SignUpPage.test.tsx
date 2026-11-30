import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryHistory } from '@tanstack/react-router';
import { vi } from 'vitest';
import { fill, strings } from '@petal/strings';
import { Root } from '#app/Root';
import { createAppRouter } from '#app/router';
import { createServices } from '#app/lib/services';
import { fakeApi, fakeAuth, platform, unauthorized } from '#app/test/fakes';

vi.mock('#app/lib/socket', async () => (await import('#app/test/fakes')).mockSocketModule());

const s = strings.auth;

function setup() {
    const signUp = vi.fn(async () => ({ error: null }));
    const api = fakeApi({
        'GET /api/config': { providers: [], appUrl: 'http://localhost:5173' },
        'GET /api/me': unauthorized,
        'GET /api/usernames/olivehart': { available: false },
        'GET /api/usernames/olive.h': { available: true },
    });
    const services = createServices(platform, {
        api,
        auth: fakeAuth({ signUp: { email: signUp } }),
    });
    const router = createAppRouter(services, createMemoryHistory({ initialEntries: ['/sign-up'] }));
    render(<Root services={services} router={router} />);
    return { signUp, router };
}

it('suggests a username from the display name, checks it and sends it with the sign-up', async () => {
    const { signUp, router } = setup();
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText(s.fields.displayName), 'Olive Hart');
    const username = screen.getByLabelText(s.username.label);
    expect(username).toHaveValue('olivehart');
    expect(await screen.findByText(new RegExp(s.username.taken))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: s.signUp.submit })).toBeDisabled();

    await user.clear(username);
    await user.type(username, 'Olive.H');
    expect(
        await screen.findByText(fill(s.username.available, { username: 'olive.h' })),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText(s.fields.email), 'olive@example.com');
    await user.type(screen.getByLabelText(s.fields.password), 'correct-horse');
    await user.click(screen.getByRole('button', { name: s.signUp.submit }));

    expect(signUp).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Olive Hart', username: 'olive.h' }),
    );
    await waitFor(() => expect(router.state.location.pathname).toBe('/verify-email'));
});
