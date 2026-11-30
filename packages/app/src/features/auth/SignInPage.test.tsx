import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryHistory } from '@tanstack/react-router';
import { vi } from 'vitest';
import { strings } from '@petal/strings';
import { Root } from '#app/Root';
import { createAppRouter } from '#app/router';
import { createServices } from '#app/lib/services';
import { ada, fakeApi, fakeAuth, platform, unauthorized } from '#app/test/fakes';

vi.mock('#app/lib/socket', async () => (await import('#app/test/fakes')).mockSocketModule());

const s = strings.auth;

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
    await user.type(await screen.findByLabelText(s.fields.email), 'ada@example.com');
    await user.type(screen.getByLabelText(s.fields.password), 'correct-horse');
    await user.click(screen.getByRole('button', { name: s.signIn.submit }));
}

it('redirects guests to sign-in, then home after signing in', async () => {
    const router = setup(() => ({ error: null }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/sign-in'));
    await fillAndSubmit();
    expect(await screen.findByRole('heading', { name: /^home$/i })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
});

it('offers to resend verification when the email is unverified', async () => {
    setup(() => ({ error: { code: 'EMAIL_NOT_VERIFIED', message: 'Email not verified' } }));
    await fillAndSubmit();
    expect(await screen.findByText(new RegExp(s.signIn.unverified))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: s.signIn.resend })).toHaveAttribute(
        'href',
        '/verify-email?email=ada%40example.com',
    );
});
