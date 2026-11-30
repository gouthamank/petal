import type { TransportStats } from '@petal/protocol';
import { strings } from '@petal/strings';
import { createStore } from '#app/lib/store';
import type { VoiceSession } from './session';

const s = strings.voice.inspector;

const HISTORY = 40;

export interface CandidatePair {
    local: string;
    remote: string;
    protocol: string;
    type: string;
    rttMs: number | null;
}

export interface StreamStats {
    key: string;
    label: string;
    userId?: string;
    kind: string;
    codec: string;
    kbps: number;
    history: number[];
    paused: boolean;
    detail: string;
}

export interface InspectorSnapshot {
    at: number;
    device: { handler: string; audio: boolean; video: boolean } | null;
    transports: Array<{ direction: 'send' | 'recv'; state: string; pair: CandidatePair | null }>;
    server: TransportStats[];
    producers: StreamStats[];
    consumers: StreamStats[];
}

export const inspector = createStore<InspectorSnapshot | null>(null);

const previous = new Map<string, { at: number; bytes: number }>();
const histories = new Map<string, number[]>();

function rate(key: string, bytes: number, at: number) {
    const prev = previous.get(key);
    previous.set(key, { at, bytes });
    const kbps =
        prev && at > prev.at
            ? Math.max(0, Math.round(((bytes - prev.bytes) * 8) / (at - prev.at)))
            : 0;
    const history = [...(histories.get(key) ?? []), kbps].slice(-HISTORY);
    histories.set(key, history);
    return { kbps, history };
}

function reportEntries(report: RTCStatsReport): Array<Record<string, unknown>> {
    const out: Array<Record<string, unknown>> = [];
    report.forEach((value) => out.push(value as Record<string, unknown>));
    return out;
}

function pairFrom(entries: Array<Record<string, unknown>>): CandidatePair | null {
    const byId = new Map(entries.map((e) => [e.id as string, e]));
    const transport = entries.find((e) => e.type === 'transport');
    const selected = transport?.selectedCandidatePairId
        ? byId.get(transport.selectedCandidatePairId as string)
        : undefined;
    const pair: Record<string, unknown> | undefined =
        selected ??
        entries.find((e) => e.type === 'candidate-pair' && e.nominated && e.state === 'succeeded');
    if (!pair) return null;
    const local = byId.get(pair.localCandidateId as string);
    const remote = byId.get(pair.remoteCandidateId as string);
    const addr = (c?: Record<string, unknown>) =>
        c ? `${c.address ?? c.ip ?? '?'}:${c.port ?? '?'}` : '?';
    return {
        local: addr(local),
        remote: addr(remote),
        protocol: String(local?.protocol ?? '?'),
        type: String(local?.candidateType ?? '?'),
        rttMs:
            typeof pair.currentRoundTripTime === 'number'
                ? Math.round(pair.currentRoundTripTime * 1000)
                : null,
    };
}

function codecOf(entries: Array<Record<string, unknown>>, rtp: Record<string, unknown>) {
    const codec = entries.find((e) => e.id === rtp.codecId);
    return codec ? (String(codec.mimeType).split('/')[1] ?? '?') : '?';
}

export async function sampleInspector(
    session: VoiceSession,
    server: TransportStats[],
): Promise<InspectorSnapshot> {
    const at = Date.now();
    const transports: InspectorSnapshot['transports'] = [];
    for (const [direction, transport] of [
        ['send', session.send],
        ['recv', session.recv],
    ] as const) {
        if (!transport) continue;
        const entries = reportEntries(
            await transport.getStats().catch(() => new Map() as unknown as RTCStatsReport),
        );
        transports.push({ direction, state: transport.connectionState, pair: pairFrom(entries) });
    }

    const producers: StreamStats[] = [];
    for (const [source, producer] of session.producers) {
        const entries = reportEntries(
            await producer.getStats().catch(() => new Map() as unknown as RTCStatsReport),
        );
        const outbound = entries.filter((e) => e.type === 'outbound-rtp');
        const bytes = outbound.reduce((n, e) => n + Number(e.bytesSent ?? 0), 0);
        const { kbps, history } = rate(`p:${producer.id}`, bytes, at);
        const top = outbound.find((e) => e.frameWidth) ?? outbound[0];
        const layers =
            outbound.length > 1
                ? s.layers(outbound.filter((e) => Number(e.bytesSent) > 0).length, outbound.length)
                : '';
        const size = top?.frameWidth
            ? `${top.frameWidth}x${top.frameHeight}@${Math.round(Number(top.framesPerSecond ?? 0))}`
            : '';
        const limit =
            top?.qualityLimitationReason && top.qualityLimitationReason !== 'none'
                ? s.limited(String(top.qualityLimitationReason))
                : '';
        producers.push({
            key: producer.id,
            label: source,
            kind: producer.kind,
            codec: top ? codecOf(entries, top) : '?',
            kbps,
            history,
            paused: producer.paused,
            detail: [size, layers, limit].filter(Boolean).join(' · '),
        });
    }

    const consumers: StreamStats[] = [];
    for (const [id, entry] of session.consumers) {
        const entries = reportEntries(
            await entry.consumer.getStats().catch(() => new Map() as unknown as RTCStatsReport),
        );
        const inbound = entries.find((e) => e.type === 'inbound-rtp');
        const { kbps, history } = rate(`c:${id}`, Number(inbound?.bytesReceived ?? 0), at);
        const lost = Number(inbound?.packetsLost ?? 0);
        const received = Number(inbound?.packetsReceived ?? 0);
        const loss = received + lost > 0 ? ((lost / (received + lost)) * 100).toFixed(1) : '0.0';
        const jitter =
            typeof inbound?.jitter === 'number' ? s.jitter(Math.round(inbound.jitter * 1000)) : '';
        const size = inbound?.frameWidth ? `${inbound.frameWidth}x${inbound.frameHeight}` : '';
        consumers.push({
            key: id,
            label: entry.source,
            userId: entry.userId,
            kind: entry.consumer.kind,
            codec: inbound ? codecOf(entries, inbound) : '?',
            kbps,
            history,
            paused: entry.consumer.paused,
            detail: [
                s.loss(loss),
                jitter,
                size,
                entry.layer !== undefined ? s.preferredLayer(entry.layer) : '',
            ]
                .filter(Boolean)
                .join(' · '),
        });
    }

    return {
        at,
        device: session.device?.loaded
            ? {
                  handler: session.device.handlerName,
                  audio: session.device.canProduce('audio'),
                  video: session.device.canProduce('video'),
              }
            : null,
        transports,
        server,
        producers,
        consumers,
    };
}

const BRAILLE = ' ⣀⣠⣤⣴⣶⣷⣿';

export function sparkline(values: number[], width = 16): string {
    const slice = values.slice(-width);
    const max = Math.max(1, ...slice);
    return slice
        .map(
            (v) =>
                BRAILLE[Math.min(BRAILLE.length - 1, Math.round((v / max) * (BRAILLE.length - 1)))],
        )
        .join('')
        .padStart(width, ' ');
}

export function formatKbps(kbps: number) {
    return kbps >= 1000 ? `${(kbps / 1000).toFixed(1)} Mbps` : `${kbps} kbps`;
}
