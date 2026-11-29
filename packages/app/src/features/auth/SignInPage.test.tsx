import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryHistory } from '@tanstack/react-router';
import { vi } from 'vitest';
import { Root } from '../../Root';
import { createAppRouter } from '../../router';
import { createServices } from '../../lib/services';
import { ada, fakeApi, fakeAuth, platform, unauthorized } from '../../test/fakes';

vi.mock('../../lib/socket', async () => (await import('../../test/fakes')).mockSocketModule());

type SignInResult = { error: { code?: string; message?: string } | null };

function setup(signIn: () => SignInResult) {
    let signedIn = false;
    const api = fakeApi({
        'GET /api/config': { providers: [], appUrl: 'http://localhost:5173' },
        'GET /api/me': () => (signedIn ? ada : unauthorized()),
        'GET /api/servers': [],
    });
    const auth = fakeAuth({
        signIn: {
            email: async () => {
                const result = signIn();
                signedIn = !result.error;
                return result;
            },
        },
    });
    const services = createServices(platform, { api, auth });
    const router = createAppRouter(services, createMemoryHistory({ initialEntries: ['/'] }));
    render(<Root services={services} router={router} />);
    return router;
}

async function fillAndSubmit() {
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Email'), 'ada@example.com');
    await user.type(screen.getByLabelText('Password'), 'correct-horse');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
}

it('redirects guests to sign-in, then home after signing in', async () => {
    const router = setup(() => ({ error: null }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/sign-in'));
    await fillAndSubmit();
    expect(await screen.findByText('Hi, Ada')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
});

it('offers to resend verification when the email is unverified', async () => {
    setup(() => ({ error: { code: 'EMAIL_NOT_VERIFIED', message: 'Email not verified' } }));
    await fillAndSubmit();
    expect(await screen.findByText(/Verify your email before signing in/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Resend the link' })).toHaveAttribute(
        'href',
        '/verify-email?email=ada%40example.com',
    );
});
