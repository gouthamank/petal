import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryHistory } from '@tanstack/react-router';
import { vi } from 'vitest';
import type { Channel, Member } from '@petal/protocol';
import { Root } from '../../Root';
import { createAppRouter } from '../../router';
import { createServices } from '../../lib/services';
import { ada, fakeApi, fakeAuth, platform, sockets } from '../../test/fakes';
import { idleVoice, participants, patchVoice, voice } from '../../voice/store';

vi.mock('../../lib/socket', async () => (await import('../../test/fakes')).mockSocketModule());
vi.mock('../../voice/controller', async (orig) => ({
    ...(await orig<typeof import('../../voice/controller')>()),
    joinVoice: vi.fn(),
    toggleMute: vi.fn(),
    leaveVoice: vi.fn(),
}));

const controller = await import('../../voice/controller');

const general: Channel = {
    id: 'c1',
    serverId: 's1',
    type: 'text',
    name: 'general',
    topic: null,
    position: 0,
};
const lounge: Channel = {
    id: 'c2',
    serverId: 's1',
    type: 'voice',
    name: 'Lounge',
    topic: null,
    position: 0,
};
const member = (userId: string, name: string): Member => ({
    userId,
    name,
    nickname: null,
    role: 'member',
    image: null,
    joinedAt: '2026-01-01T00:00:00.000Z',
});

function setup() {
    const server = { id: 's1', name: 'Garden', icon: null, ownerId: 'olive' };
    const api = fakeApi({
        'GET /api/me': ada,
        'GET /api/servers': [{ ...server, role: 'member' }],
        'GET /api/servers/s1': { server, role: 'member', channels: [general, lounge] },
        'GET /api/servers/s1/members': [member('u1', 'Ada'), member('olive', 'Olive')],
        'GET /api/servers/s1/reads': [],
    });
    const services = createServices(platform, { api, auth: fakeAuth() });
    const router = createAppRouter(
        services,
        createMemoryHistory({ initialEntries: ['/servers/s1/c2'] }),
    );
    render(<Root services={services} router={router} />);
}

beforeEach(() => {
    voice.set(idleVoice);
    participants.set({});
});

it('offers to join and shows who is already in the channel, live', async () => {
    setup();
    const join = await screen.findByRole('button', { name: 'join ♪ Lounge' });
    expect(screen.getByText('nobody is here yet.')).toBeInTheDocument();

    act(() =>
        sockets.at(-1)!.fire('voice:participants', {
            channelId: 'c2',
            participants: [
                { userId: 'olive', muted: true, deafened: false, camera: false, screen: false },
            ],
        }),
    );
    expect(await screen.findByText('muted')).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Navigation' });
    expect(within(nav).getByText('Olive')).toBeInTheDocument();

    await userEvent.click(join);
    expect(controller.joinVoice).toHaveBeenCalledWith(expect.anything(), 'c2', 's1');
});

it('shows the call bar while connected and wires its controls', async () => {
    setup();
    await screen.findByRole('button', { name: 'join ♪ Lounge' });
    act(() => patchVoice({ status: 'connected', channelId: 'c2', serverId: 's1' }));
    expect(await screen.findByText('♪ Lounge')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /mute/ }));
    expect(controller.toggleMute).toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'leave' }));
    expect(controller.leaveVoice).toHaveBeenCalled();
});
