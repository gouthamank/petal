import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryHistory } from '@tanstack/react-router';
import { vi } from 'vitest';
import type { Channel, Friend } from '@petal/protocol';
import { fill, strings } from '@petal/strings';
import { Root } from '#app/Root';
import { createAppRouter } from '#app/router';
import { createServices } from '#app/lib/services';
import { ada, fakeApi, fakeAuth, platform, serverDetail } from '#app/test/fakes';
import { participants } from '#app/voice/store';

vi.mock('#app/lib/socket', async () => (await import('#app/test/fakes')).mockSocketModule());
vi.mock('#app/voice/controller', async (orig) => ({
    ...(await orig<typeof import('#app/voice/controller')>()),
    joinVoice: vi.fn(),
}));
const controller = await import('#app/voice/controller');

const s = strings.friends;
const person = (userId: string, name: string) => ({
    userId,
    name,
    username: name.toLowerCase(),
    image: null,
});
const friend = (userId: string, name: string, status: Friend['status']): Friend => ({
    user: person(userId, name),
    status,
    since: '2026-11-30T00:00:00.000Z',
    sharesActivity: status === 'friend',
});
const lounge: Channel = {
    id: 'c2',
    serverId: 's1',
    type: 'voice',
    name: 'Lounge',
    topic: null,
    position: 0,
};
const server = { id: 's1', name: 'Garden', icon: null, ownerId: 'u1' };

function setup() {
    const posted: string[] = [];
    const api = fakeApi({
        'GET /api/me': ada,
        'GET /api/servers': [server],
        'GET /api/servers/s1': serverDetail(server, [lounge]),
        'GET /api/servers/s1/reads': [],
        'GET /api/friends': [
            friend('bea', 'Bea', 'friend'),
            friend('cy', 'Cy', 'incoming'),
            friend('dee', 'Dee', 'outgoing'),
        ],
        'POST /api/friends/cy/accept': () => {
            posted.push('accept');
            return friend('cy', 'Cy', 'friend');
        },
        'POST /api/friends': () => {
            posted.push('request');
            return friend('eve', 'Eve', 'outgoing');
        },
    });
    const services = createServices(platform, { api, auth: fakeAuth() });
    const router = createAppRouter(services, createMemoryHistory({ initialEntries: ['/'] }));
    render(<Root services={services} router={router} />);
    return { router, posted };
}

it('shows friends with their call, requests, and lets you join, accept and add', async () => {
    const { router, posted } = setup();
    await screen.findByText('@bea');
    act(() =>
        participants.set({
            c2: [
                {
                    userId: 'bea',
                    muted: false,
                    deafened: false,
                    serverMuted: false,
                    serverDeafened: false,
                    camera: false,
                    screen: false,
                },
            ],
        }),
    );
    const user = userEvent.setup();
    const bea = (await screen.findByText('@bea')).closest('div.group') as HTMLElement;
    expect(within(bea).getByText(/Lounge/)).toBeInTheDocument();
    expect(within(bea).getByText('Garden')).toBeInTheDocument();
    await user.click(within(bea).getByRole('button', { name: s.join }));
    expect(controller.joinVoice).toHaveBeenCalledWith(expect.anything(), 'c2', 's1');
    await waitFor(() => expect(router.state.location.pathname).toBe('/servers/s1/c2'));

    await router.navigate({ to: '/' });
    const cy = (await screen.findByText('@cy')).closest('div.group') as HTMLElement;
    expect(within(cy).getByText(s.incoming)).toBeInTheDocument();
    expect(
        within((await screen.findByText('@dee')).closest('div.group') as HTMLElement).getByText(
            s.outgoing,
        ),
    ).toBeInTheDocument();
    await user.click(within(cy).getByRole('button', { name: s.accept }));
    expect(posted).toContain('accept');
    await waitFor(() => expect(screen.queryByText(s.incoming)).not.toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: s.add }));
    const dialog = await screen.findByRole('dialog', { name: s.addTitle });
    await user.type(within(dialog).getByLabelText(s.username), '@eve');
    await user.click(within(dialog).getByRole('button', { name: s.send }));
    expect(posted).toContain('request');
    expect(await screen.findByText('@eve')).toBeInTheDocument();
});

it('badges incoming requests on Home in the server switcher', async () => {
    setup();
    await screen.findByText('@cy');
    await userEvent.click(screen.getByRole('button', { name: /switch server/i }));
    expect(await screen.findByLabelText(fill(s.badge, { count: 1 }))).toBeInTheDocument();
});

it("leaves out a friend's call when they don't share activity", async () => {
    setup();
    await screen.findByText('@bea');
    act(() =>
        participants.set({
            c2: [
                {
                    userId: 'cy',
                    muted: false,
                    deafened: false,
                    serverMuted: false,
                    serverDeafened: false,
                    camera: false,
                    screen: false,
                },
            ],
        }),
    );
    expect(screen.queryByRole('button', { name: s.join })).not.toBeInTheDocument();
});
