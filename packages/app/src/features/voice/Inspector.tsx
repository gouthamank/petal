import { useEffect } from 'react';
import type { TransportStats } from '@petal/protocol';
import { cn, IconButton, nameColor } from '@petal/ui';
import { currentSession, voiceSocket } from '#app/voice/controller';
import {
    formatKbps,
    inspector,
    sampleInspector,
    sparkline,
    type StreamStats,
} from '#app/voice/stats';
import { signalingLog } from '#app/voice/store';
import { dockInspector, inspectorOpen, inspectorPopped, popOutInspector } from '#app/voice/ui';
import { time } from '#app/features/chat/format';
import { ResizablePanel } from '#app/features/shell/ResizablePanel';
import { useCallInfo } from './useCallInfo';

const SAMPLE_MS = 1000;

function useSampler() {
    useEffect(() => {
        let alive = true;
        let server: TransportStats[] = [];
        let tick = 0;
        const run = async () => {
            const session = currentSession();
            const socket = voiceSocket();
            if (!session || !alive) return;
            if (tick++ % 2 === 0 && socket) {
                const res = await socket.emitWithAck('voice:stats', {}).catch(() => null);
                if (res?.ok) server = res.data;
            }
            const snapshot = await sampleInspector(session, server);
            if (alive) inspector.set(snapshot);
        };
        void run();
        const t = setInterval(() => void run(), SAMPLE_MS);
        return () => {
            alive = false;
            clearInterval(t);
        };
    }, []);
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <section className="mb-3">
            <h3 className="text-dim">── {title}</h3>
            <div className="px-[1ch]">{children}</div>
        </section>
    );
}

function Stream({ s, who }: { s: StreamStats; who?: string }) {
    return (
        <div className="mb-1">
            <div className="flex gap-[1ch]">
                {who && <span className={cn('truncate', nameColor(s.userId ?? ''))}>{who}</span>}
                <span className="text-accent">{s.label}</span>
                <span className="text-dim">{s.codec}</span>
                <span className="ml-auto">
                    {s.paused ? <span className="text-warn">paused</span> : formatKbps(s.kbps)}
                </span>
            </div>
            <div className="flex gap-[1ch] text-dim">
                <span className={s.kind === 'audio' ? 'text-cyan' : 'text-magenta'}>
                    {sparkline(s.history)}
                </span>
                <span className="truncate">{s.detail}</span>
            </div>
        </div>
    );
}

export function Inspector({ popped = false }: { popped?: boolean }) {
    useSampler();
    const snap = inspector.use();
    const log = signalingLog.use();
    const { name } = useCallInfo();

    const body = (
        <>
            <div className="flex items-center gap-[2ch] border-b border-line px-[1ch] py-1">
                <span className="mr-auto">
                    <span className="text-accent">⌁</span> webrtc inspector
                </span>
                {popped ? (
                    <IconButton label="Dock inspector" onClick={dockInspector}>
                        dock
                    </IconButton>
                ) : (
                    <IconButton label="Pop out inspector" onClick={popOutInspector}>
                        pop out
                    </IconButton>
                )}
                <IconButton
                    label="Close inspector"
                    onClick={() => (popped ? inspectorPopped.set(false) : inspectorOpen.set(false))}
                >
                    esc
                </IconButton>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto py-2">
                {!snap ? (
                    <p className="px-[1ch] text-dim">
                        join a voice channel to see live transport stats.
                    </p>
                ) : (
                    <>
                        <Section title="device">
                            {snap.device ? (
                                <span>
                                    {snap.device.handler} · audio {snap.device.audio ? '✓' : '✗'} ·
                                    video {snap.device.video ? '✓' : '✗'}
                                </span>
                            ) : (
                                <span className="text-dim">not loaded</span>
                            )}
                        </Section>
                        <Section title="transports">
                            {snap.transports.map((t) => {
                                const server = snap.server.find((s) => s.direction === t.direction);
                                return (
                                    <div key={t.direction} className="mb-1">
                                        <div className="flex gap-[1ch]">
                                            <span className="w-[5ch] text-accent">
                                                {t.direction}
                                            </span>
                                            <span
                                                className={
                                                    t.state === 'connected'
                                                        ? 'text-ok'
                                                        : 'text-warn'
                                                }
                                            >
                                                {t.state}
                                            </span>
                                            {server && (
                                                <span className="text-dim">
                                                    · ice {server.iceState} · dtls{' '}
                                                    {server.dtlsState}
                                                </span>
                                            )}
                                        </div>
                                        {t.pair && (
                                            <div className="truncate text-dim">
                                                {t.pair.protocol} {t.pair.local} ⇄ {t.pair.remote} ·{' '}
                                                {t.pair.type}
                                                {t.pair.rttMs !== null &&
                                                    ` · rtt ${t.pair.rttMs} ms`}
                                            </div>
                                        )}
                                        {server && (
                                            <div className="text-dim">
                                                server sees ↑{' '}
                                                {formatKbps(Math.round(server.recvBitrate / 1000))}{' '}
                                                ↓{' '}
                                                {formatKbps(Math.round(server.sendBitrate / 1000))}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </Section>
                        <Section title={`producers ${snap.producers.length}`}>
                            {snap.producers.length ? (
                                snap.producers.map((s) => <Stream key={s.key} s={s} />)
                            ) : (
                                <span className="text-dim">none</span>
                            )}
                        </Section>
                        <Section title={`consumers ${snap.consumers.length}`}>
                            {snap.consumers.length ? (
                                snap.consumers.map((s) => (
                                    <Stream key={s.key} s={s} who={name(s.userId)} />
                                ))
                            ) : (
                                <span className="text-dim">none</span>
                            )}
                        </Section>
                    </>
                )}
                <Section title={`signaling ${log.length}`}>
                    <div className="flex flex-col">
                        {log.slice(-60).map((l) => (
                            <div key={l.id} className={cn('truncate', l.error && 'text-err')}>
                                <span className="text-dim">
                                    {time(new Date(l.at).toISOString())}
                                </span>{' '}
                                <span
                                    className={
                                        l.dir === '→'
                                            ? 'text-warn'
                                            : l.dir === '←'
                                              ? 'text-cyan'
                                              : 'text-magenta'
                                    }
                                >
                                    {l.dir}
                                </span>{' '}
                                <span>{l.event}</span> <span className="text-dim">{l.detail}</span>
                            </div>
                        ))}
                    </div>
                </Section>
            </div>
        </>
    );
    if (popped) {
        return (
            <aside
                aria-label="WebRTC inspector"
                className="flex min-w-0 flex-1 flex-col overflow-hidden"
            >
                {body}
            </aside>
        );
    }
    return (
        <ResizablePanel
            id="inspector"
            side="right"
            label="WebRTC inspector"
            defaultWidth="52ch"
            min={320}
            max={900}
            className="animate-slide-in border-l border-line"
            bodyClassName="flex flex-col overflow-hidden"
        >
            {body}
        </ResizablePanel>
    );
}
