import { useEffect, useRef } from 'react';
import { prefs } from '#app/lib/prefs';
import { voice } from '#app/voice/store';

export function AudioSink({
    track,
    muted,
    sinkId,
}: {
    track: MediaStreamTrack;
    muted: boolean;
    sinkId: string | null;
}) {
    const ref = useRef<HTMLAudioElement>(null);
    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        el.srcObject = new MediaStream([track]);
        void el.play().catch(() => {});
    }, [track]);
    useEffect(() => {
        const el = ref.current as
            (HTMLAudioElement & { setSinkId?(id: string): Promise<void> }) | null;
        if (el?.setSinkId && sinkId) void el.setSinkId(sinkId).catch(() => {});
    }, [sinkId]);
    return <audio ref={ref} autoPlay muted={muted} />;
}

export function RemoteAudio() {
    const { remotes, deafened } = voice.use();
    const sinkId = prefs.use().speakerId;
    return (
        <div hidden>
            {Object.entries(remotes).flatMap(([userId, media]) =>
                (['mic', 'screen-audio'] as const).flatMap((source) => {
                    const m = media[source];
                    return m
                        ? [
                              <AudioSink
                                  key={`${userId}-${source}-${m.consumerId}`}
                                  track={m.track}
                                  muted={deafened}
                                  sinkId={sinkId}
                              />,
                          ]
                        : [];
                }),
            )}
        </div>
    );
}
