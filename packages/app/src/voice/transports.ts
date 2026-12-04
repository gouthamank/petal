import type { Device, types } from 'mediasoup-client';
import type {
    ClientEventAck,
    ClientEventInput,
    ClientEventName,
    MediaSource,
} from '@petal/protocol';
import { logSignal, patchVoice, voice } from './store';

const ICE_DISCONNECTED_WAIT_MS = 3_000;
const ICE_RESTART_TIMEOUT_MS = 10_000;

export type Request = <E extends ClientEventName>(
    event: E,
    input: ClientEventInput<E>,
) => Promise<ClientEventAck<E>>;

export interface TransportHost {
    request: Request;
    closed(): boolean;
    socketConnected(): boolean;
    // Called when ICE restart could not bring a transport back, so the caller can rejoin from scratch.
    onLost?: () => void;
}

// `disconnected` often heals by itself, so it gets a few seconds before an ICE restart; `failed` does not.
export class IceWatch {
    private timers = new Map<string, ReturnType<typeof setTimeout>>();

    constructor(private readonly host: TransportHost) {}

    watch(transport: types.Transport, state: string) {
        if (this.host.closed()) return;
        if (state === 'connected') {
            this.clear(transport);
            if (voice.get().status === 'reconnecting' && this.host.socketConnected())
                patchVoice({ status: 'connected' });
        } else if (state === 'disconnected' && !this.timers.has(transport.id)) {
            this.timers.set(
                transport.id,
                setTimeout(() => void this.restart(transport), ICE_DISCONNECTED_WAIT_MS),
            );
        } else if (state === 'failed') {
            this.clear(transport);
            void this.restart(transport);
        }
    }

    dispose() {
        this.timers.forEach((timer) => clearTimeout(timer));
        this.timers.clear();
    }

    private clear(transport: types.Transport) {
        clearTimeout(this.timers.get(transport.id));
        this.timers.delete(transport.id);
    }

    private async restart(transport: types.Transport) {
        if (this.host.closed() || transport.closed || !this.host.socketConnected()) return;
        patchVoice({ status: 'reconnecting' });
        try {
            const { iceParameters } = await this.host.request('voice:transport:restartIce', {
                transportId: transport.id,
            });
            await transport.restartIce({
                iceParameters: iceParameters as unknown as types.IceParameters,
            });
        } catch (err) {
            logSignal('·', 'restartIce', (err as Error).message, true);
        }
        this.clear(transport);
        this.timers.set(
            transport.id,
            setTimeout(() => {
                this.timers.delete(transport.id);
                if (!this.host.closed() && transport.connectionState !== 'connected')
                    this.host.onLost?.();
            }, ICE_RESTART_TIMEOUT_MS),
        );
    }
}

export async function createTransport(
    device: Device,
    direction: 'send' | 'recv',
    iceServers: RTCIceServer[],
    host: TransportHost,
    ice: IceWatch,
) {
    const opts = await host.request('voice:transport:create', { direction });
    const options = { ...(opts as unknown as types.TransportOptions), iceServers };
    const transport =
        direction === 'send'
            ? device.createSendTransport(options)
            : device.createRecvTransport(options);
    transport.on('connect', ({ dtlsParameters }, done, fail) => {
        host.request('voice:transport:connect', {
            transportId: transport.id,
            dtlsParameters: dtlsParameters as unknown as Record<string, unknown>,
        }).then(() => done(), fail);
    });
    if (direction === 'send') {
        transport.on('produce', ({ kind, rtpParameters, appData }, done, fail) => {
            host.request('voice:produce', {
                transportId: transport.id,
                kind,
                rtpParameters: rtpParameters as unknown as Record<string, unknown>,
                source: appData.source as MediaSource,
            }).then(({ producerId }) => done({ id: producerId }), fail);
        });
    }
    transport.on('connectionstatechange', (state) => {
        logSignal('·', `${direction}.connectionState`, state);
        ice.watch(transport, state);
    });
    return transport;
}
