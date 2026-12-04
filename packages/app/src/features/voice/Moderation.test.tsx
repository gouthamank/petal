import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryHistory } from '@tanstack/react-router';
import { vi } from 'vitest';
import {
    DEFAULT_EVERYONE,
    grant,
    PERM,
    type Channel,
    type Member,
    type Participant,
    type Role,
} from '@petal/protocol';
import { strings } from '@petal/strings';
import { Root } from '#app/Root';
import { createAppRouter } from '#app/router';
import { createServices } from '#app/lib/services';
import { prefs, updatePrefs } from '#app/lib/prefs';
import { status } from '#app/lib/status';
import {
    ada,
    everyoneRole,
    fakeApi,
    fakeAuth,
    platform,
    serverDetail,
    sockets,
} from '#app/test/fakes';
import { idleVoice, participants, patchVoice, voice } from '#app/voice/store';

vi.mock('#app/lib/socket', async () => (await import('#app/test/fakes')).mockSocketModule());
vi.mock('#app/voice/controller', async (orig) => ({
    ...(await orig<typeof import('#app/voice/controller')>()),
    joinVoice: vi.fn(),
    moveVoice: vi.fn(),
    toggleMute: vi.fn(),
}));

const controller = await import('#app/voice/controller');
const s = strings.voice;
const sm = s.moderation;

const channel = (id: string, type: Channel['type'], name: string): Channel => ({
    id,
    serverId: 's1',
    type,
    name,
    topic: null,
    position: 0,
});
const general = channel('c1', 'text', 'general');
const lounge = channel('c2', 'voice', 'Lounge');
const late = channel('c3', 'voice', 'Late Night');
const vault = channel('c4', 'voice', 'Vault');

const modRole: Role = {
    id: 'mod',
    name: 'Mod',
    color: null,
    position: 1,
    permissions: 0,
    everyone: false,
    hoist: false,
};

const member = (userId: string, name: string, roleIds: string[] = []): Member => ({
    userId,
    name,
    username: name.toLowerCase(),
    roleIds,
    image: null,
    joinedAt: '2026-01-01T00:00:00.000Z',
});

const inCall = (userId: string, extra: Partial<Participant> = {}): Participant => ({
    userId,
    muted: false,
    deafened: false,
    serverMuted: false,
    serverDeafened: false,
    camera: false,
    screen: false,
    ...extra,
});

function setup({
    permissions = DEFAULT_EVERYONE,
    myRoles = ['mod'],
    path = '/servers/s1/c2',
}: { permissions?: number; myRoles?: string[]; path?: string } = {}) {
    const server = { id: 's1', name: 'Garden', icon: null, ownerId: 'olive' };
    const api = fakeApi({
        'GET /api/me': ada,
        'GET /api/servers': [server],
        'GET /api/servers/s1': serverDetail(server, [general, lounge, late, vault], {
            roles: [modRole, everyoneRole],
            permissions,
            channelPermissions: { c4: PERM.viewChannel },
        }),
        'GET /api/servers/s1/members': [
            member('u1', 'Ada', myRoles),
            member('olive', 'Olive'),
            member('bob', 'Bob'),
            member('cara', 'Cara', ['mod']),
        ],
        'GET /api/servers/s1/reads': [],
        'GET /api/channels/c1/messages?limit=50': { messages: [], hasMore: false },
    });
    const services = createServices(platform, { api, auth: fakeAuth() });
    const router = createAppRouter(services, createMemoryHistory({ initialEntries: [path] }));
    render(<Root services={services} router={router} />);
    return router;
}

async function joinCall(list: Participant[]) {
    await screen.findByRole('navigation', { name: 'Navigation' });
    act(() => {
        patchVoice({ status: 'connected', channelId: 'c2', serverId: 's1', since: Date.now() });
        sockets.at(-1)!.fire('voice:participants', { channelId: 'c2', participants: list });
    });
}

const everyoneInCall = [inCall('u1'), inCall('olive'), inCall('bob'), inCall('cara')];

beforeEach(() => {
    voice.set(idleVoice);
    participants.set({});
    status.set(null);
    vi.mocked(controller.moveVoice).mockClear();
});

it('offers mute, deafen, move and disconnect only on people below you', async () => {
    setup({
        permissions: DEFAULT_EVERYONE | grant(['muteMembers', 'deafenMembers', 'moveMembers']),
    });
    await joinCall(everyoneInCall);
    const user = userEvent.setup();

    const bobMenus = await screen.findAllByRole('button', { name: sm.actionsFor('Bob') });
    expect(bobMenus).toHaveLength(2);
    expect(screen.queryAllByRole('button', { name: sm.actionsFor('Olive') })).toHaveLength(0);
    expect(screen.queryAllByRole('button', { name: sm.actionsFor('Cara') })).toHaveLength(0);
    expect(screen.queryAllByRole('button', { name: sm.actionsFor('Ada') })).toHaveLength(0);

    await user.click(bobMenus[0]!);
    const menu = await screen.findByRole('menu');
    const items = within(menu)
        .getAllByRole('menuitem')
        .map((i) => i.textContent?.replace('›', '').trim());
    expect(items).toEqual([
        sm.mute,
        sm.deafen,
        `♪${sm.moveTo.replace('{channel}', 'Late Night')}`,
        sm.disconnect,
    ]);
    await user.click(within(menu).getByRole('menuitem', { name: new RegExp(sm.mute) }));
    const socket = sockets.at(-1)!;
    expect(socket.emitted).toContainEqual([
        'voice:moderate',
        { channelId: 'c2', userId: 'bob', action: 'mute' },
    ]);

    await user.click(screen.getAllByRole('button', { name: sm.actionsFor('Bob') })[1]!);
    await user.click(await screen.findByRole('menuitem', { name: /Late Night/ }));
    expect(socket.emitted).toContainEqual(['voice:move', { userId: 'bob', channelId: 'c3' }]);

    await user.click(screen.getAllByRole('button', { name: sm.actionsFor('Bob') })[0]!);
    await user.click(await screen.findByRole('menuitem', { name: new RegExp(sm.disconnect) }));
    expect(socket.emitted).toContainEqual(['voice:disconnect', { channelId: 'c2', userId: 'bob' }]);
});

it('shows only what your permissions allow and offers to undo a server mute', async () => {
    setup({ permissions: DEFAULT_EVERYONE | PERM.muteMembers });
    await joinCall([inCall('u1'), inCall('bob', { serverMuted: true, muted: true })]);
    const user = userEvent.setup();
    await user.click((await screen.findAllByRole('button', { name: sm.actionsFor('Bob') }))[0]!);
    const menu = await screen.findByRole('menu');
    expect(within(menu).getAllByRole('menuitem')).toHaveLength(1);
    await user.click(within(menu).getByRole('menuitem', { name: new RegExp(sm.unmute) }));
    expect(sockets.at(-1)!.emitted).toContainEqual([
        'voice:moderate',
        { channelId: 'c2', userId: 'bob', action: 'unmute' },
    ]);
    expect(screen.getByText(sm.serverMuted)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: sm.serverMuted })).toBeInTheDocument();
});

it('hides the menu from members without moderation permissions', async () => {
    setup({ myRoles: [] });
    await joinCall(everyoneInCall);
    await screen.findByRole('region', { name: s.bar.region });
    expect(screen.queryAllByRole('button', { name: sm.actionsFor('Bob') })).toHaveLength(0);
});

it('lets anyone in the call set how loud someone plays for them', async () => {
    vi.stubGlobal(
        'MediaStream',
        class {
            constructor(readonly tracks: unknown[]) {}
        },
    );
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    setup({ myRoles: [] });
    await joinCall(everyoneInCall);
    act(() =>
        patchVoice({
            remotes: {
                bob: {
                    mic: {
                        consumerId: 'k1',
                        producerId: 'p1',
                        track: {} as MediaStreamTrack,
                        paused: false,
                    },
                },
            },
        }),
    );
    const user = userEvent.setup();
    await user.click((await screen.findAllByRole('button', { name: sm.actionsFor('Bob') }))[0]!);
    const menu = await screen.findByRole('menu');
    expect(within(menu).queryAllByRole('menuitem')).toHaveLength(0);
    const slider = within(menu).getByRole('slider', { name: sm.volumeFor('Bob') });
    fireEvent.change(slider, { target: { value: '40' } });
    expect(prefs.get().volumes).toEqual({ bob: 0.4 });
    expect(document.querySelector('audio')!.volume).toBe(0.4);
    await user.keyboard('{Escape}');

    act(() =>
        patchVoice((v) => ({
            remotes: {
                bob: {
                    ...v.remotes.bob,
                    screen: {
                        consumerId: 'k2',
                        producerId: 'p2',
                        track: {} as MediaStreamTrack,
                        paused: false,
                    },
                },
            },
        })),
    );
    await user.click(screen.getAllByRole('button', { name: sm.actionsFor('Bob') })[0]!);
    const shared = await screen.findByRole('menu');
    expect(within(shared).getByRole('slider', { name: sm.screenVolumeFor('Bob') })).toBeDisabled();
    expect(within(shared).getByText(sm.screenSilent)).toBeInTheDocument();
    expect(screen.queryAllByRole('button', { name: sm.actionsFor('Olive') })).toHaveLength(0);
    act(() => updatePrefs({ volumes: {} }));
    vi.unstubAllGlobals();
});

it('marks you as server muted and locks your own mute button', async () => {
    setup({ myRoles: [] });
    await joinCall([inCall('u1', { serverMuted: true, muted: true }), inCall('bob')]);
    const bar = await screen.findByRole('region', { name: s.bar.region });
    expect(within(bar).getByText(sm.serverMuted)).toBeInTheDocument();
    expect(voice.get()).toMatchObject({ serverMuted: true, muted: true });
    expect(within(bar).getByRole('button', { name: s.bar.unmute })).toBeDisabled();
    expect(within(bar).getByRole('button', { name: s.bar.deafen })).toBeEnabled();

    act(() =>
        sockets.at(-1)!.fire('voice:participants', {
            channelId: 'c2',
            participants: [inCall('u1', { muted: true, serverDeafened: true }), inCall('bob')],
        }),
    );
    expect(within(bar).getByText(sm.serverDeafened)).toBeInTheDocument();
    expect(within(bar).getByRole('button', { name: s.bar.deafen })).toBeDisabled();

    act(() =>
        sockets.at(-1)!.fire('voice:participants', {
            channelId: 'c2',
            participants: [inCall('u1', { muted: true }), inCall('bob')],
        }),
    );
    expect(within(bar).queryByText(sm.serverDeafened)).not.toBeInTheDocument();
    expect(within(bar).getByRole('button', { name: s.bar.unmute })).toBeEnabled();
    expect(voice.get().muted).toBe(true);
});

it('follows a move into the new channel, navigating only when viewing the call', async () => {
    const router = setup({ myRoles: [] });
    await joinCall(everyoneInCall);
    await screen.findByRole('region', { name: s.bar.region });
    act(() => sockets.at(-1)!.fire('voice:moved', { channelId: 'c3', serverId: 's1' }));
    expect(controller.moveVoice).toHaveBeenCalledWith(sockets.at(-1), 'c3', 's1');
    await waitFor(() => expect(router.state.location.pathname).toBe('/servers/s1/c3'));
});

it('switches the call without navigating when looking at another channel', async () => {
    const router = setup({ myRoles: [], path: '/servers/s1/c1' });
    await joinCall(everyoneInCall);
    act(() => sockets.at(-1)!.fire('voice:moved', { channelId: 'c3', serverId: 's1' }));
    expect(controller.moveVoice).toHaveBeenCalledWith(sockets.at(-1), 'c3', 's1');
    expect(router.state.location.pathname).toBe('/servers/s1/c1');
});

it('leaves and explains when a moderator disconnects you', async () => {
    setup({ myRoles: [] });
    await joinCall(everyoneInCall);
    await screen.findByRole('region', { name: s.bar.region });
    await act(async () => sockets.at(-1)!.fire('voice:ended', { reason: 'disconnected' }));
    await waitFor(() => expect(voice.get().status).toBe('idle'));
    expect(status.get()?.text).toBe(s.errors.disconnectedByModerator);
    expect(screen.queryByRole('region', { name: s.bar.region })).not.toBeInTheDocument();
});
