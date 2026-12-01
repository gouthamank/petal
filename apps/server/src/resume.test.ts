import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest';
import type { Invite, Participant, ServerDetail, ServerSummary } from '@petal/protocol';
import {
    createTestApp,
    createUser,
    openSocket,
    type TestApp,
    type TestUser,
} from '#server-test/helpers';
import { Client, ok, type Sock } from '#server-test/voice';

const GRACE_MS = 600;
let t: TestApp;
let sockets: Sock[] = [];

beforeAll(async () => {
    t = await createTestApp({ VOICE_RESUME_GRACE_MS: String(GRACE_MS) });
});
afterAll(() => t.close());
beforeEach(() => t.reset());
afterEach(async () => {
    sockets.forEach((s) => s.socket.close());
    sockets = [];
    await new Promise((r) => setTimeout(r, GRACE_MS + 100));
});

const open = async (u: TestUser) => {
    const s = await openSocket(t, u.token);
    sockets.push(s);
    return s;
};

async function call<T>(as: TestUser, method: 'GET' | 'POST', url: string, payload?: object) {
    return (await t.app.http.inject({ method, url, headers: as.headers, payload })).json<T>();
}

async function setup() {
    const owner = await createUser(t, 'Owner');
    const member = await createUser(t, 'Member');
    const server = await call<ServerSummary>(owner, 'POST', '/api/servers', { name: 'Garden' });
    const invite = await call<Invite>(owner, 'POST', `/api/servers/${server.id}/invites`, {});
    await call(member, 'POST', `/api/invites/${invite.code}/accept`);
    const detail = await call<ServerDetail>(owner, 'GET', `/api/servers/${server.id}`);
    const lounge = detail.channels.find((c) => c.type === 'voice')!;

    const speaker = new Client(await open(owner));
    await speaker.join(lounge.id);
    await speaker.transport('send');
    const mic = await speaker.produce('audio', 'mic');
    const listener = new Client(await open(member));
    await listener.join(lounge.id);
    await listener.transport('send');
    const own = await listener.produce('audio', 'mic');
    return { owner, member, lounge, speaker, listener, mic, own };
}

const participantIds = async (owner: TestUser, channelId: string) => {
    const s = await open(owner);
    return s.ready.voice
        .find((v) => v.channelId === channelId)
        ?.participants.map((p: Participant) => p.userId);
};

it('keeps the peer through a dropped socket and resumes it on a new one', async () => {
    const { owner, member, lounge, speaker, listener, mic, own } = await setup();
    listener.s.socket.disconnect();
    await new Promise((r) => setTimeout(r, 100));
    expect(await participantIds(owner, lounge.id)).toContain(member.id);

    const again = await open(member);
    const resumed = ok<{ producers: Array<{ producerId: string }>; ownProducerIds: string[] }>(
        await again.socket.emitWithAck('voice:resume', { channelId: lounge.id }),
    );
    expect(resumed.producers.map((p) => p.producerId)).toEqual([mic.id]);
    expect(resumed.ownProducerIds).toEqual([own.id]);

    await new Promise((r) => setTimeout(r, GRACE_MS + 100));
    expect(await participantIds(owner, lounge.id)).toContain(member.id);
    const state = await again.socket.emitWithAck('voice:state', { muted: true, deafened: false });
    expect(state.ok).toBe(true);
    expect(speaker.s.events.map(([e]) => e)).not.toContain('voice:producer:closed');
});

it('removes the peer once the grace period passes without a resume', async () => {
    const { owner, member, lounge, listener } = await setup();
    listener.s.socket.disconnect();
    await new Promise((r) => setTimeout(r, GRACE_MS + 150));
    expect(await participantIds(owner, lounge.id)).not.toContain(member.id);

    const late = await open(member);
    const res = await late.socket.emitWithAck('voice:resume', { channelId: lounge.id });
    expect(res.ok ? null : res.error.code).toBe('NOT_FOUND');
});

it('restarts ICE on a transport with fresh parameters', async () => {
    const { listener } = await setup();
    const transport = listener.send!;
    const res = ok<{ iceParameters: { usernameFragment: string } }>(
        await listener.s.socket.emitWithAck('voice:transport:restartIce', {
            transportId: transport.id,
        }),
    );
    expect(res.iceParameters.usernameFragment).toEqual(expect.any(String));
    const missing = await listener.s.socket.emitWithAck('voice:transport:restartIce', {
        transportId: 'nope',
    });
    expect(missing.ok ? null : missing.error.code).toBe('NOT_FOUND');
});
