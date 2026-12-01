import { strings } from '@petal/strings';
import { useEffect, useState } from 'react';
import { Button, Check, Choice, Field, Select } from '@petal/ui';
import { useMediaDevices } from '#app/features/voice/devices';
import { CameraTest, MicTest, Sensitivity, SpeakerTest } from './DeviceTest';
import { keyLabel } from '#app/features/voice/usePushToTalk';
import { setPushToTalk } from '#app/voice/controller';
import { prefs, updatePrefs } from '#app/lib/prefs';
import { Content, rich } from '#app/lib/rich';
import { NO_KEYS, useMediaQuery } from '#app/lib/media';
import { Section } from './Section';

const s = strings.settings;

const suppressions = ['off', 'standard', 'strong'] as const;

export function VoiceTab() {
    const p = prefs.use();
    const touch = useMediaQuery(NO_KEYS);
    const { mics, cameras, speakers } = useMediaDevices();
    const picker = (
        label: string,
        list: Array<{ id: string; label: string }>,
        value: string | null,
        key: 'micId' | 'cameraId' | 'speakerId',
        labelled = true,
    ) => {
        const select = (
            <Select
                label={label}
                value={value ?? ''}
                onValueChange={(id) => updatePrefs({ [key]: id || null })}
                options={[
                    { value: '', label: s.voice.systemDefault },
                    ...list.map((d) => ({ value: d.id, label: d.label, content: true })),
                ]}
            />
        );
        return labelled ? <Field label={label}>{select}</Field> : select;
    };
    return (
        <>
            <Section title={s.voice.sections.input} className="flex flex-col gap-3">
                {picker(s.voice.microphone, mics, p.micId, 'micId')}
                <MicTest />
                <Field label={s.voice.noiseSuppression}>
                    <Choice
                        label={s.voice.noiseSuppression}
                        value={p.noiseSuppression}
                        onChange={(noiseSuppression) => updatePrefs({ noiseSuppression })}
                        options={suppressions.map((value) => ({
                            value,
                            label: s.voice.suppression[value],
                        }))}
                    />
                </Field>
                <Field label={s.voice.sensitivity}>
                    <Sensitivity />
                </Field>
                {!touch && <PushToTalk />}
                {!mics.length && <p className="text-dim">{s.voice.devicesHint}</p>}
            </Section>
            <Section title={s.voice.sections.output} className="flex flex-col gap-3">
                {speakers.length > 0 && picker(s.voice.speaker, speakers, p.speakerId, 'speakerId')}
                <SpeakerTest />
            </Section>
            <Section title={s.voice.sections.camera} className="flex flex-col gap-3">
                {picker(s.voice.camera, cameras, p.cameraId, 'cameraId', false)}
                <CameraTest />
            </Section>
        </>
    );
}

function PushToTalk() {
    const p = prefs.use();
    const [listening, setListening] = useState(false);

    useEffect(() => {
        if (!listening) return;
        // Capture on window runs before the settings layer's own Esc handler, so Esc only cancels.
        const pick = (e: KeyboardEvent) => {
            e.preventDefault();
            e.stopPropagation();
            if (e.code !== 'Escape') updatePrefs({ pttKey: e.code });
            setListening(false);
        };
        window.addEventListener('keydown', pick, { once: true, capture: true });
        return () => window.removeEventListener('keydown', pick, { capture: true });
    }, [listening]);

    return (
        <div className="flex flex-wrap items-center gap-x-[2ch]">
            <Check
                checked={p.pushToTalk}
                onChange={(pushToTalk) => {
                    updatePrefs({ pushToTalk });
                    void setPushToTalk(pushToTalk);
                }}
            >
                {s.voice.pushToTalk} <span className="text-dim">· {s.voice.pushToTalkNote}</span>
            </Check>
            {p.pushToTalk && (
                <Button variant="ghost" onClick={() => setListening(true)}>
                    {listening
                        ? s.voice.pressKey
                        : rich(s.voice.key, { key: <Content>{keyLabel(p.pttKey)}</Content> })}
                </Button>
            )}
        </div>
    );
}
