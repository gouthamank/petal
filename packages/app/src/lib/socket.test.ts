import { strings } from '@petal/strings';
import { emitAck, type PetalSocket } from './socket';
import { FakeSocket } from '#app/test/fakes';

const asSocket = (s: FakeSocket) => s as unknown as PetalSocket;

it('fails at once while offline instead of buffering', async () => {
    const socket = new FakeSocket();
    socket.connected = false;
    const res = await emitAck(asSocket(socket), 'message:delete', { messageId: 'm1' });
    expect(res).toEqual({
        ok: false,
        error: { code: 'INTERNAL', message: strings.shell.offline.action },
    });
    expect(socket.emitted).toEqual([]);
});

it('reports a timeout when no ack comes back', async () => {
    const socket = new FakeSocket();
    socket.acks['message:delete'] = () => {
        throw new Error('operation has timed out');
    };
    const res = await emitAck(asSocket(socket), 'message:delete', { messageId: 'm1' });
    expect(res.ok ? null : res.error.message).toBe(strings.shell.offline.timeout);
});
