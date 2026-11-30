import { Device, FakeHandler, types as client } from 'mediasoup-client';
import * as fakeParameters from 'mediasoup-client/fakeParameters';
import type { JoinVoiceAck } from '@petal/protocol';
import type { openSocket } from './helpers';

export type Sock = Awaited<ReturnType<typeof openSocket>>;

export const ok = <T>(res: { ok: boolean; data?: T; error?: unknown }) => {
    if (!res.ok) throw new Error(`expected ok, got ${JSON.stringify(res)}`);
    return res.data as T;
};

export class Client {
    device!: Device;
    send?: client.Transport;
    recv?: client.Transport;
    constructor(readonly s: Sock) {}

    async join(channelId: string) {
        const ack = ok<JoinVoiceAck>(await this.s.socket.emitWithAck('voice:join', { channelId }));
        this.device = await Device.factory({
            handlerFactory: FakeHandler.createFactory(fakeParameters),
        });
        await this.device.load({
            routerRtpCapabilities: ack.routerRtpCapabilities as unknown as client.RtpCapabilities,
        });
        return ack;
    }

    async transport(direction: 'send' | 'recv') {
        const opts = ok<client.TransportOptions>(
            await this.s.socket.emitWithAck('voice:transport:create', { direction }),
        );
        const transport =
            direction === 'send'
                ? this.device.createSendTransport(opts)
                : this.device.createRecvTransport(opts);
        transport.on('connect', ({ dtlsParameters }, done, fail) => {
            this.s.socket
                .emitWithAck('voice:transport:connect', {
                    transportId: transport.id,
                    dtlsParameters: dtlsParameters as never,
                })
                .then((r) => (r.ok ? done() : fail(new Error(r.error.message))));
        });
        transport.on('produce', ({ kind, rtpParameters, appData }, done, fail) => {
            this.s.socket
                .emitWithAck('voice:produce', {
                    transportId: transport.id,
                    kind,
                    rtpParameters: rtpParameters as never,
                    source: appData.source as 'mic',
                })
                .then((r) =>
                    r.ok ? done({ id: r.data.producerId }) : fail(new Error(r.error.message)),
                );
        });
        if (direction === 'send') this.send = transport;
        else this.recv = transport;
        return transport;
    }

    async produce(kind: 'audio' | 'video', source: string) {
        const track = {
            id: `${source}-track`,
            kind,
            enabled: true,
            readyState: 'live',
            addEventListener() {},
            removeEventListener() {},
            stop() {},
            clone() {
                return this;
            },
        } as unknown as NonNullable<client.ProducerOptions['track']>;
        return this.send!.produce({ track, appData: { source } });
    }

    async consume(producerId: string) {
        const opts = ok<{
            id: string;
            producerId: string;
            kind: 'audio' | 'video';
            rtpParameters: unknown;
        }>(
            await this.s.socket.emitWithAck('voice:consume', {
                producerId,
                rtpCapabilities: this.device.rtpCapabilities as never,
            }),
        );
        const consumer = await this.recv!.consume({
            id: opts.id,
            producerId: opts.producerId,
            kind: opts.kind,
            rtpParameters: opts.rtpParameters as client.RtpParameters,
        });
        ok(await this.s.socket.emitWithAck('voice:consumer:resume', { consumerId: consumer.id }));
        return consumer;
    }
}
