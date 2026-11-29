import * as mediasoup from 'mediasoup';
import type { types } from 'mediasoup';

export interface WorkerSlot {
    worker: types.Worker;
    webRtcServer: types.WebRtcServer;
}

export interface WorkerPool {
    next(): WorkerSlot;
    close(): void;
    readonly size: number;
}

export async function createWorkerPool(opts: {
    count: number;
    announcedIp: string;
    portBase?: number;
    onDied?(worker: types.Worker): void;
}): Promise<WorkerPool> {
    const slots: WorkerSlot[] = [];
    for (let i = 0; i < opts.count; i++) {
        const worker = await mediasoup.createWorker({ logLevel: 'warn' });
        worker.on('died', () => opts.onDied?.(worker));
        const port = opts.portBase === undefined ? undefined : opts.portBase + i;
        const webRtcServer = await worker.createWebRtcServer({
            listenInfos: [
                { protocol: 'udp', ip: '0.0.0.0', announcedAddress: opts.announcedIp, port },
                { protocol: 'tcp', ip: '0.0.0.0', announcedAddress: opts.announcedIp, port },
            ],
        });
        slots.push({ worker, webRtcServer });
    }
    let cursor = 0;
    return {
        size: slots.length,
        next: () => slots[cursor++ % slots.length]!,
        close: () => slots.forEach((s) => s.worker.close()),
    };
}
