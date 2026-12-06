import { strings } from '@petal/strings';
import { Button, cn, Icon, type IconName } from '@petal/ui';
import { retryMic } from '#app/voice/controller';
import { MIC_BLOCKED, MIC_RETRYABLE } from '#app/voice/mic';
import { voice } from '#app/voice/store';
import { useServices } from '#app/lib/services';

const s = strings.voice.bar;
const sm = strings.voice.moderation;

interface Notice {
    icon: IconName;
    text: string;
    detail?: string;
    action?: { label: string; run(): void };
}

export const micFailed = (error: string | null) =>
    error !== null && (error === MIC_BLOCKED || MIC_RETRYABLE.has(error));

// Problems that last for the call, one at a time: a moderator's hold outranks the mic's own trouble.
function useNotice(): Notice | null {
    const v = voice.use();
    const { platform } = useServices();
    if (v.serverDeafened)
        return { icon: 'headphones', text: sm.serverDeafened, detail: sm.deafenedHint };
    if (v.serverMuted) return { icon: 'mic', text: sm.serverMuted, detail: sm.mutedHint };
    if (v.error && MIC_RETRYABLE.has(v.error))
        return {
            icon: 'mic',
            text: v.error,
            action: { label: s.retryMic, run: () => void retryMic() },
        };
    if (v.error === MIC_BLOCKED) {
        const open = platform.openPrivacySettings;
        return {
            icon: 'mic',
            text: v.error,
            action: open && { label: s.openSettings, run: () => open('microphone') },
        };
    }
    return null;
}

// Desktop gives it a row of its own; on a phone it sits above the controls, one line until expanded.
export function CallNotice({ layout }: { layout: 'row' | 'strip' | 'box' }) {
    const notice = useNotice();
    if (!notice) return null;
    const wraps = layout === 'box';
    return (
        <p
            role="status"
            data-morph-in={layout === 'row' ? undefined : ''}
            className={cn(
                'flex items-center gap-[1ch] text-warn',
                layout === 'row'
                    ? 'basis-full'
                    : 'mb-2 rounded-box border border-warn px-[1.5ch] py-1 text-[0.9em]',
            )}
        >
            <Icon boxed off name={notice.icon} />
            <span className={cn('min-w-0 flex-1', !wraps && 'truncate')}>
                {wraps ? (notice.detail ?? notice.text) : notice.text}
            </span>
            {notice.action && (
                <Button className="shrink-0" onClick={notice.action.run}>
                    {notice.action.label}
                </Button>
            )}
        </p>
    );
}
