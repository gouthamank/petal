import { useEffect } from 'react';
import type { MediaSource, TransportStats } from '@petal/protocol';
import { strings } from '@petal/strings';
import { CloseKey, cn, Icon, IconButton, nameColor, PaneHeader } from '@petal/ui';
import { useEscape } from '#app/features/shell/useEscape';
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
import { Content, rich } from '#app/lib/rich';
import { useCallInfo } from './useCallInfo';

const s = strings.voice.inspector;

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

function Stream({ stream, who }: { stream: StreamStats; who?: string }) {
    return (
        <div className="mb-1">
            <div className="flex gap-[1ch]">
                {who && (
                    <span className={cn('truncate petal-content', nameColor(stream.userId ?? ''))}>
                        {who}
                    </span>
                )}
                <span className="text-accent">
                    {s.sources[stream.label as MediaSource] ?? stream.label}
                </span>
                <span className="petal-content text-dim">{stream.codec}</span>
                <span className="ml-auto">
                    {stream.paused ? (
                        <span className="text-warn">{s.paused}</span>
                    ) : (
                        <Content>{formatKbps(stream.kbps)}</Content>
                    )}
                </span>
            </div>
            <div className="flex gap-[1ch] text-dim">
                <span className={stream.kind === 'audio' ? 'text-cyan' : 'text-magenta'}>
                    {sparkline(stream.history)}
                </span>
                <span className="truncate">{stream.detail}</span>
            </div>
        </div>
    );
}

const closeDocked = () => inspectorOpen.set(false);
const closePopped = () => inspectorPopped.set(false);

export function Inspector({ popped = false }: { popped?: boolean }) {
    useSampler();
    const close = popped ? closePopped : closeDocked;
    useEscape(close);
    const snap = inspector.use();
    const log = signalingLog.use();
    const { name } = useCallInfo();

    const body = (
        <>
            <PaneHeader className="gap-[2ch]">
                <span className="mr-auto">
                    <span className="text-accent" aria-hidden>
                        ⌁
                    </span>{' '}
                    {s.title}
                </span>
                {popped ? (
                    <IconButton label={s.dockLabel} onClick={dockInspector}>
                        {s.dock}
                    </IconButton>
                ) : (
                    <IconButton label={s.popOutLabel} onClick={popOutInspector}>
                        {s.popOut}
                    </IconButton>
                )}
                <IconButton label={s.closeLabel} onClick={close}>
                    <CloseKey>{strings.common.keys.esc}</CloseKey>
                </IconButton>
            </PaneHeader>
            <div className="min-h-0 flex-1 overflow-y-auto py-2">
                {!snap ? (
                    <p className="px-[1ch] text-dim">{s.empty}</p>
                ) : (
                    <>
                        <Section title={s.device}>
                            {snap.device ? (
                                <span>
                                    {rich(s.deviceSummary, {
                                        handler: <Content>{snap.device.handler}</Content>,
                                        audio: snap.device.audio ? (
                                            <Icon name="check" />
                                        ) : (
                                            <Icon name="cross" />
                                        ),
                                        video: snap.device.video ? (
                                            <Icon name="check" />
                                        ) : (
                                            <Icon name="cross" />
                                        ),
                                    })}
                                </span>
                            ) : (
                                <span className="text-dim">{s.notLoaded}</span>
                            )}
                        </Section>
                        <Section title={s.transports}>
                            {snap.transports.map((t) => {
                                const server = snap.server.find((x) => x.direction === t.direction);
                                return (
                                    <div key={t.direction} className="mb-1">
                                        <div className="flex gap-[1ch]">
                                            <span className="petal-content w-[5ch] text-accent">
                                                {t.direction}
                                            </span>
                                            <span
                                                className={cn(
                                                    'petal-content',
                                                    t.state === 'connected'
                                                        ? 'text-ok'
                                                        : 'text-warn',
                                                )}
                                            >
                                                {t.state}
                                            </span>
                                            {server && (
                                                <span className="petal-content text-dim">
                                                    · ICE {server.iceState} · DTLS{' '}
                                                    {server.dtlsState}
                                                </span>
                                            )}
                                        </div>
                                        {t.pair && (
                                            <div className="petal-content truncate text-dim">
                                                {t.pair.protocol} {t.pair.local} ⇄ {t.pair.remote} ·{' '}
                                                {t.pair.type}
                                                {t.pair.rttMs !== null &&
                                                    ` · RTT ${t.pair.rttMs} ms`}
                                            </div>
                                        )}
                                        {server && (
                                            <div className="text-dim">
                                                {rich(s.serverSees, {
                                                    up: (
                                                        <Content>
                                                            {formatKbps(
                                                                Math.round(
                                                                    server.recvBitrate / 1000,
                                                                ),
                                                            )}
                                                        </Content>
                                                    ),
                                                    down: (
                                                        <Content>
                                                            {formatKbps(
                                                                Math.round(
                                                                    server.sendBitrate / 1000,
                                                                ),
                                                            )}
                                                        </Content>
                                                    ),
                                                })}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </Section>
                        <Section title={s.producers(snap.producers.length)}>
                            {snap.producers.length ? (
                                snap.producers.map((p) => <Stream key={p.key} stream={p} />)
                            ) : (
                                <span className="text-dim">{s.none}</span>
                            )}
                        </Section>
                        <Section title={s.consumers(snap.consumers.length)}>
                            {snap.consumers.length ? (
                                snap.consumers.map((c) => (
                                    <Stream key={c.key} stream={c} who={name(c.userId)} />
                                ))
                            ) : (
                                <span className="text-dim">{s.none}</span>
                            )}
                        </Section>
                    </>
                )}
                <Section title={s.signaling(log.length)}>
                    <div className="flex flex-col">
                        {log.slice(-60).map((l) => (
                            <div
                                key={l.id}
                                className={cn('petal-content truncate', l.error && 'text-err')}
                            >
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
            <aside aria-label={s.title} className="flex min-w-0 flex-1 flex-col overflow-hidden">
                {body}
            </aside>
        );
    }
    return (
        <ResizablePanel
            id="inspector"
            side="right"
            label={s.title}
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
