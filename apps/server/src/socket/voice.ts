import type { types } from 'mediasoup';
import type { DmService } from '#server/services/dms';
import type { VoiceService } from '#server/voice/service';
import type { Realtime } from './realtime';
import { handle, type AppSocket } from './register';

export function registerVoiceHandlers(
    socket: AppSocket,
    { voice, realtime, dms }: { voice: VoiceService; realtime: Realtime; dms: DmService },
) {
    const me = () => socket.data.user.id;
    const room = () => voice.current(me(), socket.id);

    handle(socket, 'voice:join', async ({ channelId }) => {
        const { ring, ...ack } = await voice.join(me(), socket.id, channelId);
        if (ring.length) {
            // A 1:1 stays hidden for the recipient until first contact; a call counts.
            for (const userId of await dms.reveal(channelId)) {
                realtime.toUser(userId).emit('dm:upserted', await dms.getFor(userId, channelId));
            }
            realtime
                .toUsers(ring)
                .emit('call:ring', { channelId, userId: me(), name: socket.data.user.name });
        }
        return ack;
    });

    handle(socket, 'call:decline', async ({ channelId }) => {
        await voice.decline(me(), channelId);
        return {};
    });

    handle(socket, 'voice:resume', ({ channelId }) => voice.resume(me(), socket.id, channelId));

    handle(socket, 'voice:transport:restartIce', ({ transportId }) =>
        voice.restartIce(me(), socket.id, transportId),
    );

    handle(socket, 'voice:leave', async () => {
        await voice.leaveIfSocket(me(), socket.id);
        return {};
    });

    handle(socket, 'voice:transport:create', async ({ direction }) =>
        (await room()).createTransport(me(), direction),
    );

    handle(socket, 'voice:transport:connect', async ({ transportId, dtlsParameters }) => {
        await (
            await room()
        ).connectTransport(me(), transportId, dtlsParameters as unknown as types.DtlsParameters);
        return {};
    });

    handle(socket, 'voice:produce', ({ transportId, kind, rtpParameters, source }) =>
        voice.produce(me(), socket.id, {
            transportId,
            kind,
            rtpParameters: rtpParameters as unknown as types.RtpParameters,
            source,
        }),
    );

    handle(socket, 'voice:producer:close', async ({ producerId }) => {
        await voice.closeProducer(me(), socket.id, producerId);
        return {};
    });

    handle(socket, 'voice:producer:pause', async ({ producerId, paused }) => {
        await (await room()).pauseProducer(me(), producerId, paused);
        return {};
    });

    handle(socket, 'voice:consume', async ({ producerId, rtpCapabilities }) =>
        (await room()).consume(
            me(),
            producerId,
            rtpCapabilities as unknown as types.RtpCapabilities,
        ),
    );

    handle(socket, 'voice:consumer:resume', async ({ consumerId }) => {
        await (await room()).resumeConsumer(me(), consumerId);
        return {};
    });

    handle(socket, 'voice:consumer:layers', async ({ consumerId, spatialLayer }) => {
        await (await room()).setConsumerLayers(me(), consumerId, spatialLayer);
        return {};
    });

    handle(socket, 'voice:state', async (state) => {
        await voice.setState(me(), socket.id, state);
        return {};
    });

    handle(socket, 'voice:moderate', async (input) => {
        await voice.moderate(me(), input);
        return {};
    });

    handle(socket, 'voice:move', async (input) => {
        await voice.move(me(), input);
        return {};
    });

    handle(socket, 'voice:disconnect', async (input) => {
        await voice.disconnect(me(), input);
        return {};
    });

    handle(socket, 'voice:stats', async () => (await room()).stats(me()));

    socket.on('disconnect', () => voice.socketDropped(me(), socket.id));
}
