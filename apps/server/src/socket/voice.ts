import type { types } from 'mediasoup';
import type { VoiceService } from '../voice/service';
import { handle, type AppSocket } from './register';

export function registerVoiceHandlers(socket: AppSocket, voice: VoiceService) {
    const me = () => socket.data.user.id;
    const room = () => voice.current(me(), socket.id);

    handle(socket, 'voice:join', ({ channelId }) => voice.join(me(), socket.id, channelId));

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

    handle(socket, 'voice:stats', async () => (await room()).stats(me()));

    socket.on('disconnect', () => void voice.leaveIfSocket(me(), socket.id));
}
