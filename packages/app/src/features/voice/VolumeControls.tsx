import { strings } from '@petal/strings';
import { cn } from '@petal/ui';
import { useMe } from '#app/features/shell/useMe';
import { prefs } from '#app/lib/prefs';
import { voice } from '#app/voice/store';
import { canSetVolume, setVolume, volumeOf, type AudioSource } from '#app/voice/volume';

const s = strings.voice.moderation;

// Only someone you're hearing right now, in the call you're in, has a volume to set.
export function useHasVolume(userId: string, channelId: string) {
    const v = voice.use();
    const me = useMe();
    return (
        userId !== me.id &&
        canSetVolume() &&
        v.channelId === channelId &&
        v.status !== 'idle' &&
        !!v.remotes[userId]?.mic
    );
}

export function VolumeControls({
    userId,
    channelId,
    name,
}: {
    userId: string;
    channelId: string;
    name: string;
}) {
    const shown = useHasVolume(userId, channelId);
    const remotes = voice.use().remotes;
    const volumes = prefs.use().volumes;
    if (!shown) return null;
    const media = remotes[userId];
    // A share shows its slider even without sound, so the control isn't a mystery when it appears.
    const sources: AudioSource[] =
        media?.screen || media?.['screen-audio'] ? ['mic', 'screen-audio'] : ['mic'];
    return (
        <div className="flex flex-col gap-2 px-[2ch] py-2">
            {sources.map((source) => {
                const value = Math.round(volumeOf(volumes, userId, source) * 100);
                const silent = source === 'screen-audio' && !media?.['screen-audio'];
                return (
                    <label
                        key={source}
                        className={cn('flex flex-col gap-1', silent && 'opacity-60')}
                    >
                        <span className="flex justify-between text-dim">
                            <span>{source === 'mic' ? s.volume : s.screenVolume}</span>
                            {!silent && <span className="tabular-nums">{value}%</span>}
                        </span>
                        <input
                            type="range"
                            min={0}
                            max={100}
                            step={5}
                            value={value}
                            disabled={silent}
                            aria-label={
                                source === 'mic' ? s.volumeFor(name) : s.screenVolumeFor(name)
                            }
                            // Arrow keys move the slider, not the menu's highlight.
                            onKeyDown={(e) => e.stopPropagation()}
                            onChange={(e) =>
                                setVolume(userId, source, Number(e.target.value) / 100)
                            }
                            className="h-[28px] w-full disabled:cursor-not-allowed min-w-[22ch] rounded-[3px] accent-accent outline-none focus-visible:ring-2 focus-visible:ring-accent"
                        />
                        {silent && <span className="text-[0.85em] text-dim">{s.screenSilent}</span>}
                    </label>
                );
            })}
        </div>
    );
}
